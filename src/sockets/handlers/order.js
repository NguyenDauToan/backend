
'use strict';

const { z } = require('zod');

const {
    Order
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

const orderSchema = z.object({

    orderId: z.string()
        .regex(/^[a-fA-F0-9]{24}$/)

}).strict();

async function assertOrderAccess(orderId, actor) {

    const order = await Order.findById(orderId)
        .select('_id userId storeId status paymentStatus')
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
                PERMISSIONS.ORDER_READ_OWN
            )
        ) {

            throw createEventError(
                'FORBIDDEN',
                'Bạn không có quyền xem đơn hàng'
            );
        }

        return order;
    }

    if (
        !hasPermission(
            actor.role,
            PERMISSIONS.ORDER_READ_ALL
        )
    ) {

        throw createEventError(
            'FORBIDDEN',
            'Bạn không có quyền xem đơn hàng'
        );
    }

    return order;
}

function registerOrderHandlers(app, socket) {

    // JOIN ORDER
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.ORDER_JOIN,
        {
            schema: orderSchema,
            max: 30
        },
        async (data, actor) => {

            const order = await assertOrderAccess(
                data.orderId,
                actor
            );

            await socket.join(
                orderRoom(data.orderId)
            );

            return {
                orderId: String(order._id),
                status: order.status,
                paymentStatus: order.paymentStatus,
                joined: true
            };
        }
    );

    // LEAVE ORDER
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.ORDER_LEAVE,
        {
            schema: orderSchema,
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

module.exports = registerOrderHandlers;
