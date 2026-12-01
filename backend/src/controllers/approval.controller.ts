import { ah } from '../utils/async-handler';
import type { Notifier } from '../services/notifier.service';
import * as approvalService from '../services/approval.service';

export function approvalController(notifier: Notifier) {
  return {
    list: ah(async (req, res) => {
      res.json(await approvalService.listApprovals(req.user!, req.query as never));
    }),

    approve: ah(async (req, res) => {
      res.json({ data: await approvalService.approve(req.user!, Number(req.params.id), notifier) });
    }),

    reject: ah(async (req, res) => {
      res.json({ data: await approvalService.reject(req.user!, Number(req.params.id), req.body.reason, notifier) });
    }),
  };
}
