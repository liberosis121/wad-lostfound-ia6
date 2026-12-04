// Starts the API. `DESK_KEY=<a long random value> npm start` → http://localhost:3001
// test/helpers.js starts this file with its own PORT, DESK_KEY and UPLOAD_DIR:
// keep reading all three from the environment.
import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3001;
const deskKey = process.env.DESK_KEY;
const uploadDir = process.env.UPLOAD_DIR || 'uploads';

const app = createApp({ deskKey, uploadDir });
app.listen(port, () => {
  console.log(`Lost and found API on http://localhost:${port}`);
});
