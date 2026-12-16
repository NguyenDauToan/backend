'use strict';

const EARTH_RADIUS_KM = 6371.0088;

function isValidCoordinates(latitude, longitude) {
    return (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
    );
}

function validateCoordinates(latitude, longitude) {
    if (!isValidCoordinates(latitude, longitude)) {
        throw new RangeError('Invalid coordinates');
    }
}

function toRadians(degrees) {
    return degrees * Math.PI / 180;
}

function haversineDistance(
    lat1,
    lng1,
    lat2,
    lng2
) {
    validateCoordinates(lat1, lng1);
    validateCoordinates(lat2, lng2);

    const deltaLat = toRadians(lat2 - lat1);
    const deltaLng = toRadians(lng2 - lng1);

    const a =
        Math.sin(deltaLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(deltaLng / 2) ** 2;

    const safeA = Math.min(1, Math.max(0, a));

    const c = 2 * Math.atan2(
        Math.sqrt(safeA),
        Math.sqrt(1 - safeA)
    );

    return EARTH_RADIUS_KM * c;
}

function distanceInMeters(
    lat1,
    lng1,
    lat2,
    lng2
) {
    return Math.round(
        haversineDistance(
            lat1,
            lng1,
            lat2,
            lng2
        ) * 1000
    );
}

function toGeoJSONPoint(latitude, longitude) {
    validateCoordinates(latitude, longitude);

    return {
        type: 'Point',
        coordinates: [
            longitude,
            latitude
        ]
    };
}

function fromGeoJSONPoint(point) {
    if (
        point?.type !== 'Point' ||
        !Array.isArray(point.coordinates) ||
        point.coordinates.length !== 2
    ) {
        throw new Error('Invalid GeoJSON Point');
    }

    const [longitude, latitude] =
        point.coordinates;

    validateCoordinates(latitude, longitude);

    return {
        latitude,
        longitude
    };
}

function isWithinRadius(
    lat1,
    lng1,
    lat2,
    lng2,
    radiusKm
) {
    if (
        !Number.isFinite(radiusKm) ||
        radiusKm < 0
    ) {
        throw new RangeError('Invalid radius');
    }

    return haversineDistance(
        lat1,
        lng1,
        lat2,
        lng2
    ) <= radiusKm;
}

function buildNearQuery(
    latitude,
    longitude,
    maxDistanceMeters = 10000
) {
    if (
        !Number.isFinite(maxDistanceMeters) ||
        maxDistanceMeters <= 0
    ) {
        throw new RangeError('Invalid distance');
    }

    return {
        $near: {
            $geometry: toGeoJSONPoint(
                latitude,
                longitude
            ),
            $maxDistance: maxDistanceMeters
        }
    };
}

module.exports = {
    EARTH_RADIUS_KM,
    isValidCoordinates,
    validateCoordinates,
    toRadians,
    haversineDistance,
    distanceInMeters,
    toGeoJSONPoint,
    fromGeoJSONPoint,
    isWithinRadius,
    buildNearQuery
};