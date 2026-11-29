import { startWeChatSidecar } from '../../dist/sidecar/bridge.js';

startWeChatSidecar().catch((err) => {
  console.error('[WeChat Sidecar] Fatal error:', err);
  process.exit(1);
});
