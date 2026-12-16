'use strict';

const { ERROR_CODES } = require('./errorCodes');

const SUCCESS_MESSAGES = Object.freeze({
    SUCCESS: 'Thao tác thành công',
    CREATED: 'Tạo dữ liệu thành công',
    UPDATED: 'Cập nhật dữ liệu thành công',
    DELETED: 'Xóa dữ liệu thành công',

    REGISTER_SUCCESS: 'Đăng ký tài khoản thành công',
    LOGIN_SUCCESS: 'Đăng nhập thành công',
    LOGOUT_SUCCESS: 'Đăng xuất thành công',
    TOKEN_REFRESHED: 'Làm mới phiên đăng nhập thành công',
    PASSWORD_CHANGED: 'Đổi mật khẩu thành công',

    PRODUCT_CREATED: 'Thêm sản phẩm thành công',
    PRODUCT_UPDATED: 'Cập nhật sản phẩm thành công',
    PRODUCT_DELETED: 'Xóa sản phẩm thành công',

    CART_UPDATED: 'Cập nhật giỏ hàng thành công',
    CART_ITEM_ADDED: 'Đã thêm sản phẩm vào giỏ hàng',
    CART_ITEM_REMOVED: 'Đã xóa sản phẩm khỏi giỏ hàng',

    ORDER_CREATED: 'Đặt hàng thành công',
    ORDER_UPDATED: 'Cập nhật đơn hàng thành công',
    ORDER_CANCELLED: 'Hủy đơn hàng thành công',

    PAYMENT_SUCCESS: 'Thanh toán thành công',
    REFUND_SUCCESS: 'Hoàn tiền thành công',

    VOUCHER_APPLIED: 'Áp dụng mã giảm giá thành công',

    REVIEW_CREATED: 'Gửi đánh giá thành công',

    MESSAGE_SENT: 'Gửi tin nhắn thành công',
    TICKET_CREATED: 'Tạo yêu cầu hỗ trợ thành công',

    FILE_UPLOADED: 'Tải tệp lên thành công'
});

const ERROR_MESSAGES = Object.freeze({
    [ERROR_CODES.INTERNAL_SERVER_ERROR]:
        'Đã xảy ra lỗi hệ thống',

    [ERROR_CODES.BAD_REQUEST]:
        'Yêu cầu không hợp lệ',

    [ERROR_CODES.VALIDATION_ERROR]:
        'Dữ liệu đầu vào không hợp lệ',

    [ERROR_CODES.NOT_FOUND]:
        'Không tìm thấy dữ liệu',

    [ERROR_CODES.UNAUTHORIZED]:
        'Vui lòng đăng nhập',

    [ERROR_CODES.FORBIDDEN]:
        'Bạn không có quyền thực hiện thao tác này',

    [ERROR_CODES.PERMISSION_DENIED]:
        'Bạn không có quyền truy cập',

    [ERROR_CODES.INVALID_CREDENTIALS]:
        'Thông tin đăng nhập không chính xác',

    [ERROR_CODES.TOKEN_EXPIRED]:
        'Phiên đăng nhập đã hết hạn',

    [ERROR_CODES.TOKEN_INVALID]:
        'Phiên đăng nhập không hợp lệ',

    [ERROR_CODES.USER_BLOCKED]:
        'Tài khoản đã bị khóa',

    [ERROR_CODES.USER_INACTIVE]:
        'Tài khoản chưa được kích hoạt',

    [ERROR_CODES.USER_NOT_FOUND]:
        'Không tìm thấy người dùng',

    [ERROR_CODES.EMAIL_ALREADY_EXISTS]:
        'Email đã được sử dụng',

    [ERROR_CODES.PHONE_ALREADY_EXISTS]:
        'Số điện thoại đã được sử dụng',

    [ERROR_CODES.PRODUCT_NOT_FOUND]:
        'Không tìm thấy sản phẩm',

    [ERROR_CODES.PRODUCT_INACTIVE]:
        'Sản phẩm hiện không được bán',

    [ERROR_CODES.OUT_OF_STOCK]:
        'Sản phẩm đã hết hàng',

    [ERROR_CODES.INSUFFICIENT_STOCK]:
        'Số lượng sản phẩm trong kho không đủ',

    [ERROR_CODES.CART_EMPTY]:
        'Giỏ hàng đang trống',

    [ERROR_CODES.INVALID_QUANTITY]:
        'Số lượng sản phẩm không hợp lệ',

    [ERROR_CODES.ORDER_NOT_FOUND]:
        'Không tìm thấy đơn hàng',

    [ERROR_CODES.ORDER_CANNOT_CANCEL]:
        'Không thể hủy đơn hàng này',

    [ERROR_CODES.INVALID_ORDER_TRANSITION]:
        'Không thể chuyển sang trạng thái đơn hàng này',

    [ERROR_CODES.PAYMENT_FAILED]:
        'Thanh toán không thành công',

    [ERROR_CODES.VOUCHER_NOT_FOUND]:
        'Mã giảm giá không tồn tại',

    [ERROR_CODES.VOUCHER_EXPIRED]:
        'Mã giảm giá đã hết hạn',

    [ERROR_CODES.VOUCHER_USAGE_LIMIT]:
        'Mã giảm giá đã hết lượt sử dụng',

    [ERROR_CODES.VOUCHER_USER_LIMIT]:
        'Bạn đã sử dụng hết lượt giảm giá',

    [ERROR_CODES.VOUCHER_MIN_ORDER]:
        'Đơn hàng chưa đạt giá trị tối thiểu',

    [ERROR_CODES.VOUCHER_NOT_APPLICABLE]:
        'Mã giảm giá không áp dụng cho đơn hàng này',

    [ERROR_CODES.ADDRESS_NOT_FOUND]:
        'Không tìm thấy địa chỉ',

    [ERROR_CODES.DELIVERY_OUT_OF_RANGE]:
        'Địa chỉ nằm ngoài phạm vi giao hàng',

    [ERROR_CODES.CONVERSATION_CLOSED]:
        'Cuộc trò chuyện đã kết thúc',

    [ERROR_CODES.FILE_TOO_LARGE]:
        'Dung lượng tệp vượt quá giới hạn',

    [ERROR_CODES.INVALID_FILE_TYPE]:
        'Định dạng tệp không được hỗ trợ',

    [ERROR_CODES.RATE_LIMIT_EXCEEDED]:
        'Bạn đang gửi quá nhiều yêu cầu. Vui lòng thử lại sau',

    [ERROR_CODES.SERVICE_UNAVAILABLE]:
        'Dịch vụ tạm thời không khả dụng',

    [ERROR_CODES.DATABASE_ERROR]:
        'Không thể xử lý dữ liệu lúc này',

    [ERROR_CODES.REDIS_ERROR]:
        'Dịch vụ tạm thời gặp sự cố',

    [ERROR_CODES.GOOGLE_MAPS_ERROR]:
        'Không thể xử lý thông tin bản đồ',

    [ERROR_CODES.RUST_SERVICE_ERROR]:
        'Không thể xử lý yêu cầu lúc này'
});

function getErrorMessage(code) {
    return Object.hasOwn(ERROR_MESSAGES, code)
        ? ERROR_MESSAGES[code]
        : ERROR_MESSAGES[ERROR_CODES.INTERNAL_SERVER_ERROR];
}

module.exports = {
    SUCCESS_MESSAGES,
    ERROR_MESSAGES,
    getErrorMessage
};