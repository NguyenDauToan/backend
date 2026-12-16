const env = require('./env');

const googleMapsConfig = {
    enabled: env.GOOGLE_MAPS_ENABLED,

    apiKey: env.GOOGLE_MAPS_API_KEY,

    timeout: env.GOOGLE_MAPS_TIMEOUT,

    language: 'vi',

    region: 'VN',

    units: 'METRIC',

    endpoints: {
        geocoding:
            'https://maps.googleapis.com/maps/api/geocode/json',

        autocomplete:
            'https://places.googleapis.com/v1/places:autocomplete',

        placeDetails:
            'https://places.googleapis.com/v1/places',

        computeRoutes:
            'https://routes.googleapis.com/directions/v2:computeRoutes',

        computeRouteMatrix:
            'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix'
    },

    routes: {
        travelMode: 'DRIVE',

        routingPreference: 'TRAFFIC_AWARE',

        computeAlternativeRoutes: false
    },

    delivery: {
        defaultRadiusKm: 10,

        maxDistanceKm: 30
    }
};

module.exports = googleMapsConfig;
