import * as bookingService from '../services/admin-booking.service';
import * as homestayService from '../services/admin-homestay.service';
import * as reviewService from '../services/admin-review.service';
import { adminStats } from '../services/admin-stats.service';
import * as userService from '../services/admin-user.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import type {
  ListAdminBookingsQuery,
  ListAdminHomestaysQuery,
  ListAdminReviewsQuery,
  ListUsersQuery,
} from '../validators/admin.validator';

export const stats = asyncHandler(async (_req, res) => {
  res.json({ data: await adminStats() });
});

// ----- Người dùng -----

export const listUsers = asyncHandler(async (req, res) => {
  res.json(await userService.listUsers(getQuery<ListUsersQuery>(req)));
});

export const lockUser = asyncHandler(async (req, res) => {
  res.json({ data: await userService.lockUser(req.user!, getId(req), req.body.reason) });
});

export const unlockUser = asyncHandler(async (req, res) => {
  res.json({ data: await userService.unlockUser(getId(req)) });
});

export const resetPassword = asyncHandler(async (req, res) => {
  res.json({ data: await userService.resetPassword(getId(req)) });
});

// ----- Homestay -----

export const listHomestays = asyncHandler(async (req, res) => {
  res.json(await homestayService.listHomestays(getQuery<ListAdminHomestaysQuery>(req)));
});

export const hideHomestay = asyncHandler(async (req, res) => {
  res.json({ data: await homestayService.hideHomestay(getId(req), req.body.reason) });
});

export const unhideHomestay = asyncHandler(async (req, res) => {
  res.json({ data: await homestayService.unhideHomestay(getId(req)) });
});

// ----- Đơn đặt phòng -----

export const listBookings = asyncHandler(async (req, res) => {
  res.json(await bookingService.listBookings(getQuery<ListAdminBookingsQuery>(req)));
});

export const getBooking = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.getBooking(getId(req)) });
});

export const cancelBooking = asyncHandler(async (req, res) => {
  res.json({ data: await bookingService.adminCancelBooking(req.user!, getId(req), req.body.reason) });
});

// ----- Đánh giá -----

export const listReviews = asyncHandler(async (req, res) => {
  res.json(await reviewService.listReviews(getQuery<ListAdminReviewsQuery>(req)));
});

export const hideReview = asyncHandler(async (req, res) => {
  res.json({ data: await reviewService.hideReview(getId(req), req.body.reason) });
});

export const unhideReview = asyncHandler(async (req, res) => {
  res.json({ data: await reviewService.unhideReview(getId(req)) });
});
