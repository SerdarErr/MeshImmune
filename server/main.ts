import { startServer } from './index.ts';

const port = Number(process.env.PORT ?? 8080);
startServer(port).then(() => console.log(`MeshImmune relay listening on :${port}`));
