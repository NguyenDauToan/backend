const env = require('./env');

const firebaseConfig = {
    enabled: env.FIREBASE_ENABLED,

    credentials: {
        projectId: env.FIREBASE_PROJECT_ID,

        clientEmail: env.FIREBASE_CLIENT_EMAIL,

        privateKey: env.FIREBASE_PRIVATE_KEY
            .replace(/\\n/g, '\n')
    },

    notification: {
        defaultTitle: env.APP_NAME,

        android: {
            priority: 'high',

            notification: {
                channelId: 'sales_notifications',

                sound: 'default'
            }
        },

        apns: {
            payload: {
                aps: {
                    sound: 'default'
                }
            }
        }
    },

    batchSize: 500
};

module.exports = firebaseConfig;
