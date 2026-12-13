"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const typeorm_1 = require("typeorm");
const api_errors_1 = require("../../helpers/api-errors");
const permissions_1 = require("../../middlewares/permissions");
const notificationRepository_1 = require("../../repositories/notificationRepository");
class NotificationController {
    /**
     * Lista as notificações do usuário logado
     */
    async list(req, res) {
        var _a, _b;
        const user = await (0, permissions_1.decoder)(req);
        const limit = Number(req.query.limit) || 20;
        const page = Number(req.query.page) || 1;
        const skip = (page - 1) * limit;
        const [notifications, counts] = await Promise.all([
            notificationRepository_1.notificationRepository.find({
                where: { user_id: user.id },
                order: { created_at: "DESC" },
                take: limit,
                skip,
            }),
            notificationRepository_1.notificationRepository
                .createQueryBuilder("n")
                .select("COUNT(*)::int", "total")
                .addSelect("COUNT(*) FILTER (WHERE n.read_at IS NULL)::int", "unreadCount")
                .where("n.user_id = :userId", { userId: user.id })
                .getRawOne(),
        ]);
        const total = Number((_a = counts === null || counts === void 0 ? void 0 : counts.total) !== null && _a !== void 0 ? _a : 0);
        const unreadCount = Number((_b = counts === null || counts === void 0 ? void 0 : counts.unreadCount) !== null && _b !== void 0 ? _b : 0);
        return res.json({
            notifications,
            total,
            unreadCount,
            page,
            limit,
        });
    }
    /**
     * Retorna a quantidade de notificações não lidas
     */
    async getUnreadCount(req, res) {
        const user = await (0, permissions_1.decoder)(req);
        const unreadCount = await notificationRepository_1.notificationRepository.count({
            where: {
                user_id: user.id,
                read_at: (0, typeorm_1.IsNull)(),
            },
        });
        return res.json({ unreadCount });
    }
    /**
     * Marca uma notificação como lida
     */
    async markAsRead(req, res) {
        const user = await (0, permissions_1.decoder)(req);
        const { notification_id } = req.params;
        const notification = await notificationRepository_1.notificationRepository.findOne({
            where: {
                id: notification_id,
                user_id: user.id,
            },
        });
        if (!notification) {
            throw new api_errors_1.NotFoundError("Notification not found");
        }
        notification.read_at = new Date();
        await notificationRepository_1.notificationRepository.save(notification);
        return res.json({
            message: "Notification marked as read",
            notification,
        });
    }
    /**
     * Marca todas as notificações do usuário como lidas
     */
    async markAllAsRead(req, res) {
        const user = await (0, permissions_1.decoder)(req);
        await notificationRepository_1.notificationRepository.update({
            user_id: user.id,
            read_at: (0, typeorm_1.IsNull)(),
        }, {
            read_at: new Date(),
        });
        return res.json({
            message: "All notifications marked as read",
        });
    }
}
exports.default = new NotificationController();
