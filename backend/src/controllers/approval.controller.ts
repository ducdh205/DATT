import * as approvalService from '../services/approval.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import type { ListApprovalsQuery } from '../validators/approval.validator';

export const list = asyncHandler(async (req, res) => {
  res.json(await approvalService.listApprovals(req.user!, getQuery<ListApprovalsQuery>(req)));
});

export const approve = asyncHandler(async (req, res) => {
  res.json({ data: await approvalService.approve(req.user!, getId(req)) });
});

export const reject = asyncHandler(async (req, res) => {
  res.json({ data: await approvalService.reject(req.user!, getId(req), req.body.reason) });
});
