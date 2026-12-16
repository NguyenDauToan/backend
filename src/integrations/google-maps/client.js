
'use strict';

const env = require('../../config/env');

const { ERROR_CODES } = require('../../constants');

const {
    BadRequestError,
    NotFoundError,
    ServiceUnavailableError,
    ExternalServiceError
} = require('../../errors');

const {
    isValidCoordinates
} = require('../../utils/geo');

class GoogleMapsClient {

    constructor() {
        this.enabled = env.GOOGLE_MAPS_ENABLED;

        this.apiKey = env.GOOGLE_MAPS_API_KEY;

        this.timeout = env.GOOGLE_MAPS_TIMEOUT;

        this.placesURL =
            'https://places.googleapis.com/v1';

        this.routesURL =
            'https://routes.googleapis.com/directions/v2';

        this.geocodingURL =
            'https://maps.googleapis.com/maps/api/geocode/json';
    }

    // ==========================
    // HELPERS
    // ==========================

    assertEnabled() {
        if (!this.enabled || !this.apiKey) {
            throw new ServiceUnavailableError(
                'Dịch vụ Google Maps chưa được cấu hình',
                ERROR_CODES.GOOGLE_MAPS_ERROR
            );
        }
    }

    assertCoordinates(coordinates) {
        if (
            !coordinates ||
            !isValidCoordinates(
                coordinates.latitude,
                coordinates.longitude
            )
        ) {
            throw new BadRequestError(
                'Tọa độ không hợp lệ',
                ERROR_CODES.INVALID_COORDINATES
            );
        }
    }

    async request(url, options = {}) {
        this.assertEnabled();

        try {
            const response = await fetch(url, {
                ...options,

                redirect: 'error',

                signal: AbortSignal.timeout(
                    this.timeout
                )
            });

            if (!response.ok) {
                if (
                    response.status === 429 ||
                    response.status >= 500
                ) {
                    throw new ServiceUnavailableError(
                        'Google Maps đang tạm thời quá tải',
                        ERROR_CODES.GOOGLE_MAPS_ERROR
                    );
                }

                throw new ExternalServiceError(
                    ERROR_CODES.GOOGLE_MAPS_ERROR
                );
            }

            return await response.json();

        } catch (error) {
            if (error.isOperational) {
                throw error;
            }

            throw new ExternalServiceError(
                ERROR_CODES.GOOGLE_MAPS_ERROR
            );
        }
    }

    getHeaders(fieldMask) {
        return {
            'Content-Type': 'application/json',

            'X-Goog-Api-Key': this.apiKey,

            ...(fieldMask
                ? {
                    'X-Goog-FieldMask': fieldMask
                }
                : {})
        };
    }

    // ==========================
    // AUTOCOMPLETE ADDRESS
    // ==========================

    async autocomplete(
        input,
        sessionToken = null
    ) {
        if (
            typeof input !== 'string' ||
            input.trim().length < 2 ||
            input.length > 200
        ) {
            throw new BadRequestError(
                'Nội dung tìm kiếm không hợp lệ'
            );
        }

        const body = {
            input: input.trim(),

            languageCode: 'vi',

            regionCode: 'VN',

            includedRegionCodes: ['vn']
        };

        if (sessionToken) {
            body.sessionToken = sessionToken;
        }

        const result = await this.request(
            `${this.placesURL}/places:autocomplete`,
            {
                method: 'POST',

                headers: this.getHeaders(
                    'suggestions.placePrediction.placeId,' +
                    'suggestions.placePrediction.text,' +
                    'suggestions.placePrediction.structuredFormat'
                ),

                body: JSON.stringify(body)
            }
        );

        return (result.suggestions || [])
            .filter(item => item.placePrediction)
            .map(item => {
                const place = item.placePrediction;

                return {
                    placeId: place.placeId,

                    description:
                        place.text?.text || '',

                    mainText:
                        place.structuredFormat
                            ?.mainText?.text || '',

                    secondaryText:
                        place.structuredFormat
                            ?.secondaryText?.text || ''
                };
            });
    }

    // ==========================
    // PLACE DETAILS
    // ==========================

    async getPlaceDetails(
        placeId,
        sessionToken = null
    ) {
        if (
            typeof placeId !== 'string' ||
            !placeId.trim() ||
            placeId.length > 500
        ) {
            throw new BadRequestError(
                'Place ID không hợp lệ'
            );
        }

        const url = new URL(
            `${this.placesURL}/places/` +
            encodeURIComponent(placeId)
        );

        url.searchParams.set(
            'languageCode',
            'vi'
        );

        url.searchParams.set(
            'regionCode',
            'VN'
        );

        if (sessionToken) {
            url.searchParams.set(
                'sessionToken',
                sessionToken
            );
        }

        const place = await this.request(
            url,
            {
                method: 'GET',

                headers: this.getHeaders(
                    'id,formattedAddress,location,addressComponents'
                )
            }
        );

        this.assertCoordinates(place.location);

        return {
            placeId: place.id,

            formattedAddress:
                place.formattedAddress,

            coordinates: {
                latitude:
                    place.location.latitude,

                longitude:
                    place.location.longitude
            },

            addressComponents:
                place.addressComponents || []
        };
    }

    // ==========================
    // GEOCODE
    // ==========================

    async geocode(address) {
        if (
            typeof address !== 'string' ||
            !address.trim() ||
            address.length > 500
        ) {
            throw new BadRequestError(
                'Địa chỉ không hợp lệ'
            );
        }

        const url = new URL(this.geocodingURL);

        url.searchParams.set(
            'address',
            address.trim()
        );

        url.searchParams.set('key', this.apiKey);

        url.searchParams.set('language', 'vi');

        url.searchParams.set(
            'components',
            'country:VN'
        );

        const result = await this.request(url);

        return this.parseGeocodingResult(result);
    }

    // ==========================
    // REVERSE GEOCODE
    // ==========================

    async reverseGeocode(latitude, longitude) {
        this.assertCoordinates({
            latitude,
            longitude
        });

        const url = new URL(this.geocodingURL);

        url.searchParams.set(
            'latlng',
            `${latitude},${longitude}`
        );

        url.searchParams.set('key', this.apiKey);

        url.searchParams.set('language', 'vi');

        const result = await this.request(url);

        return this.parseGeocodingResult(result);
    }

    parseGeocodingResult(result) {
        if (result.status === 'ZERO_RESULTS') {
            throw new NotFoundError(
                'Không tìm thấy địa chỉ phù hợp',
                ERROR_CODES.ADDRESS_NOT_FOUND
            );
        }

        if (result.status !== 'OK') {
            throw new ExternalServiceError(
                ERROR_CODES.GOOGLE_MAPS_ERROR
            );
        }

        const address = result.results?.[0];

        if (!address?.geometry?.location) {
            throw new NotFoundError(
                'Không tìm thấy địa chỉ'
            );
        }

        return {
            placeId: address.place_id,

            formattedAddress:
                address.formatted_address,

            coordinates: {
                latitude:
                    address.geometry.location.lat,

                longitude:
                    address.geometry.location.lng
            },

            addressComponents:
                address.address_components || []
        };
    }

    // ==========================
    // COMPUTE ROUTE
    // ==========================

    async computeRoute(origin, destination) {
        this.assertCoordinates(origin);

        this.assertCoordinates(destination);

        const body = {
            origin: {
                location: {
                    latLng: {
                        latitude: origin.latitude,

                        longitude: origin.longitude
                    }
                }
            },

            destination: {
                location: {
                    latLng: {
                        latitude: destination.latitude,

                        longitude: destination.longitude
                    }
                }
            },

            travelMode: 'DRIVE',

            routingPreference: 'TRAFFIC_AWARE',

            computeAlternativeRoutes: false,

            languageCode: 'vi-VN',

            units: 'METRIC'
        };

        const result = await this.request(
            `${this.routesURL}:computeRoutes`,
            {
                method: 'POST',

                headers: this.getHeaders(
                    'routes.distanceMeters,routes.duration'
                ),

                body: JSON.stringify(body)
            }
        );

        const route = result.routes?.[0];

        if (!route) {
            throw new BadRequestError(
                'Không tìm được tuyến đường giao hàng',
                ERROR_CODES.DELIVERY_UNAVAILABLE
            );
        }

        const duration = String(
            route.duration || ''
        );

        if (!/^\d+(\.\d+)?s$/.test(duration)) {
            throw new ExternalServiceError(
                ERROR_CODES.GOOGLE_MAPS_ERROR
            );
        }

        const durationSeconds = Math.ceil(
            Number(duration.slice(0, -1))
        );

        if (
            !Number.isSafeInteger(
                route.distanceMeters
            ) ||
            route.distanceMeters < 0 ||
            !Number.isSafeInteger(durationSeconds)
        ) {
            throw new ExternalServiceError(
                ERROR_CODES.GOOGLE_MAPS_ERROR
            );
        }

        return {
            distanceMeters: route.distanceMeters,

            distanceKm: Number(
                (route.distanceMeters / 1000)
                    .toFixed(2)
            ),

            durationSeconds,

            durationMinutes: Math.ceil(
                durationSeconds / 60
            ),

            source: 'GOOGLE_MAPS'
        };
    }
}

module.exports = new GoogleMapsClient();
