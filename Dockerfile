FROM node:24.22.2-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG CUSTOMER
ENV NEXT_TELEMETRY_DISABLED=1
RUN node tools/build-customer.mjs "$CUSTOMER" /package
RUN pnpm prune --prod && chmod -R a+rX /package /app/node_modules /app/tools/hosted.mjs

FROM node:24.22.2-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PRODUCT_HOSTED=1 PRODUCT_DATA=core
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /package ./
COPY --from=build /app/tools/hosted.mjs ./hosted.mjs
USER node
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node","-e","fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"]
CMD ["node","hosted.mjs"]
