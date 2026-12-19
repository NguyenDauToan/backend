
'use strict';

const { z } = require('zod');

const {
    Order,
    Delivery
} = require('../../models');

const {
    ROLES,
    PERMISSIONS,
    SOCKET_EVENTS,
    hasPermission
} = require('../../constants');

const {
    orderRoom
} = require('../rooms');

const {
    registerEvent,
    createEventError
} = require('../guard');

const deliverySchema = z.object({

    orderId: z.string()
        .regex(/^[a-fA-F0-9]{24}$/)

}).strict();

async function assertDeliveryAccess(
    orderId,
    actor
) {

    const order = await Order.findById(orderId)
        .select('_id userId storeId')
        .lean()
        .exec();

    if (!order) {

        throw createEventError(
            'ORDER_NOT_FOUND',
            'Không tìm thấy đơn hàng'
        );
    }

    if (actor.role === ROLES.CUSTOMER) {

        if (
            String(order.userId) !== actor.id ||
            !hasPermission(
                actor.role,
                PERMISSIONS.DELIVERY_TRACK_OWN
            )
        ) {

            throw createEventError(
                'FORBIDDEN',
                'Bạn không có quyền theo dõi đơn hàng'
            );
        }

    } else {

        if (
            !hasPermission(
                actor.role,
                PERMISSIONS.DELIVERY_READ_ALL
            )
        ) {

            throw createEventError(
                'FORBIDDEN',
                'Bạn không có quyền theo dõi giao hàng'
            );
        }
    }

    return order;
}

function registerDeliveryHandlers(app, socket) {

    // JOIN DELIVERY TRACKING
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.DELIVERY_JOIN,
        {
            schema: deliverySchema,
            max: 30
        },
        async (data, actor) => {

            await assertDeliveryAccess(
                data.orderId,
                actor
            );

            const delivery = await Delivery.findOne({
                orderId: data.orderId
            })
                .select(
                    'orderId status trackingCode ' +
                    'currentLocation estimatedDeliveryAt ' +
                    'lastLocationUpdatedAt'
                )
                .lean()
                .exec();

            if (!delivery) {

                throw createEventError(
                    'DELIVERY_NOT_FOUND',
                    'Chưa có thông tin giao hàng'
                );
            }

            await socket.join(
                orderRoom(data.orderId)
            );

            return {
                joined: true,
                delivery
            };
        }
    );

    // LEAVE DELIVERY TRACKING
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.DELIVERY_LEAVE,
        {
            schema: deliverySchema,
            max: 30
        },
        async data => {

            await socket.leave(
                orderRoom(data.orderId)
            );

            return {
                orderId: data.orderId,
                joined: false
            };
        }
    );
}

module.exports = registerDeliveryHandlers;
