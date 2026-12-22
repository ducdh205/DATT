import { config } from './config';
import { createApp } from './app';
import { expireStalePending } from './services/booking-host.service';
import { HttpNotifier } from './services/notifier.service';

const HOUR_MS = 60 * 60 * 1000;

const app = createApp({ notifier: new HttpNotifier(config.aiServiceUrl, config.serviceKey) });
app.listen(config.port, () => {
  console.log(`backend listening on :${config.port}`);
});

/** Cancel pending bookings left unconfirmed past their check-in day, now and every hour. */
function expirePending() {
  expireStalePending()
    .then((n) => n > 0 && console.log(`expired ${n} stale pending booking(s)`))
    .catch((err) => console.error('expire pending bookings failed', err));
}
expirePending();
setInterval(expirePending, HOUR_MS).unref();
