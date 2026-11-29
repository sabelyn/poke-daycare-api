import "reflect-metadata";
import createApp from "./app";
import createContainer from "./container";
import { AppDataSource } from "./data/dataSource";

AppDataSource.initialize()
  .then(dataSource => {
    const app = createApp(createContainer(dataSource));

    const port = process.env.PORT || 3000;
    app.listen(port, error => {
      if (error) {
        throw error;
      }
      console.log(`Now listening on port ${port}`);
    });
  })
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
