import { createApp } from './app';
import { config } from './config';
import { expireStalePending } from './services/booking-host.service';
import { HttpNotifier } from './services/notifier.service';

const HOUR_MS = 60 * 60 * 1000;

const app = createApp({ notifier: new HttpNotifier(config.aiServiceUrl, config.serviceKey) });
app.listen(config.port, () => {
  console.log(`backend listening on :${config.port}`);
});

/** Hủy các đơn đã tới ngày nhận phòng mà chủ nhà vẫn chưa xác nhận. Chạy lúc khởi động và mỗi giờ. */
async function expirePending() {
  try {
    const count = await expireStalePending();
    if (count > 0) console.log(`expired ${count} stale pending booking(s)`);
  } catch (error) {
    console.error('expire pending bookings failed', error);
  }
}
expirePending();
setInterval(expirePending, HOUR_MS).unref();
