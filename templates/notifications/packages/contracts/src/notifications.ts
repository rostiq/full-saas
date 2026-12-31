import { z } from 'zod';
import { accountRoles,accountStates } from './admin';
export const notificationPageSize=25;
const notificationId=z.string().min(1).max(160);
const timestamp=z.number().int().positive().max(8_640_000_000_000_000);
export const notificationQuerySchema=z.object({cursor:notificationId.nullable()}).strict();
export const notificationReadSchema=z.object({id:notificationId}).strict();
export const notificationSchema=z.object({
  id:notificationId,
  previousRole:z.enum(accountRoles),nextRole:z.enum(accountRoles),
  previousState:z.enum(accountStates),nextState:z.enum(accountStates),
  occurredAt:timestamp,readAt:timestamp.nullable(),
}).strict();
export const notificationPageSchema=z.object({items:z.array(notificationSchema).max(notificationPageSize),nextCursor:notificationId.nullable()}).strict();
export const notificationReceiptSchema=z.object({id:notificationId,readAt:timestamp}).strict();
export type Notification=z.infer<typeof notificationSchema>;
export type NotificationPage=z.infer<typeof notificationPageSchema>;
