'use strict';

const TIMEZONE = 'Asia/Ho_Chi_Minh';

const vietnamDateFormatter = new Intl.DateTimeFormat(
    'vi-VN',
    {
        timeZone: TIMEZONE,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    }
);

const vietnamDateTimeFormatter =
    new Intl.DateTimeFormat('vi-VN', {
        timeZone: TIMEZONE,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    });

function toValidDate(value) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        throw new Error('Invalid date');
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new Error('Invalid date');
    }

    return date;
}

function now() {
    return new Date();
}

function formatDate(value = new Date()) {
    return vietnamDateFormatter.format(
        toValidDate(value)
    );
}

function formatDateTime(value = new Date()) {
    return vietnamDateTimeFormatter.format(
        toValidDate(value)
    );
}

function addMilliseconds(date, milliseconds) {
    if (!Number.isFinite(milliseconds)) {
        throw new Error('Invalid duration');
    }

    return toValidDate(
        toValidDate(date).getTime() + milliseconds
    );
}

function addMinutes(date, minutes) {
    return addMilliseconds(date, minutes * 60000);
}

function addHours(date, hours) {
    return addMilliseconds(date, hours * 3600000);
}

function addDays(date, days) {
    return addMilliseconds(date, days * 86400000);
}

function isExpired(date) {
    return toValidDate(date).getTime() <= Date.now();
}

function getVietnamDateParts(value = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(toValidDate(value));

    return Object.fromEntries(
        parts
            .filter(part => part.type !== 'literal')
            .map(part => [part.type, part.value])
    );
}

function getVietnamDateKey(value = new Date()) {
    const { year, month, day } =
        getVietnamDateParts(value);

    return `${year}-${month}-${day}`;
}

function startOfVietnamDay(value = new Date()) {
    const dateKey = getVietnamDateKey(value);

    return new Date(
        `${dateKey}T00:00:00+07:00`
    );
}

function getVietnamDayRange(value = new Date()) {
    const start = startOfVietnamDay(value);

    return {
        start,
        endExclusive: addDays(start, 1)
    };
}

function getVietnamMonthRange(value = new Date()) {
    const { year, month } =
        getVietnamDateParts(value);

    const start = new Date(
        `${year}-${month}-01T00:00:00+07:00`
    );

    const nextMonth = Number(month) === 12
        ? 1
        : Number(month) + 1;

    const nextYear = Number(month) === 12
        ? Number(year) + 1
        : Number(year);

    const endExclusive = new Date(
        `${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+07:00`
    );

    return {
        start,
        endExclusive
    };
}

module.exports = {
    TIMEZONE,
    toValidDate,
    now,
    formatDate,
    formatDateTime,
    addMilliseconds,
    addMinutes,
    addHours,
    addDays,
    isExpired,
    getVietnamDateKey,
    startOfVietnamDay,
    getVietnamDayRange,
    getVietnamMonthRange
};