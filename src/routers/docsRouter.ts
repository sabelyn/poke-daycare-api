import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import openApiDocument from "../openapi/document";

const omitCredentials = (req: { credentials?: string }) => {
  req.credentials = "omit";
  return req;
};

const docsRouterFactory = () => {
  const router = Router();

  router.get("/openapi.json", (_req, res) => {
    res.json(openApiDocument);
  });
  router.use(
    "/docs",
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, {
      customSiteTitle: "Pokemon Daycare API",
      swaggerOptions: {
        requestInterceptor: omitCredentials,
        tryItOutEnabled: true,
        validatorUrl: null,
      },
    }),
  );

  return router;
};

export default docsRouterFactory;
