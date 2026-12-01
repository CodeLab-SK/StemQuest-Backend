# StemQuest backend

This repository contains the Node.js API. Install dependencies with `npm ci`,
configure `MONGO_URI`, `JWT_SECRET`, and `PORT` in the deployment environment,
then run `npm start`. Use `.env.example` as a template for local configuration;
never commit your real `.env` file.

The frontend is maintained in the separate `StemquestFrontend` repository and
can be deployed as a static site on Vercel. After deploying this API, set
`window.STEMQUEST_API_URL` in the frontend's `config.js` to the API's public URL.
The API currently allows cross-origin requests; lock CORS to the deployed
frontend origin before production use.
