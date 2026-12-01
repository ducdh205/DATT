import { config } from './config';
import { createApp } from './app';
import { HttpNotifier } from './services/notifier.service';

const app = createApp({ notifier: new HttpNotifier(config.aiServiceUrl, config.serviceKey) });
app.listen(config.port, () => {
  console.log(`backend listening on :${config.port}`);
});
