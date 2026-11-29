import "reflect-metadata";
import createApp from "./app";
import { PORT } from "./config";
import createContainer from "./container";
import { AppDataSource } from "./data/dataSource";

AppDataSource.initialize()
  .then(dataSource => {
    const app = createApp(createContainer(dataSource));

    app.listen(PORT, error => {
      if (error) {
        throw error;
      }
      console.log(`Now listening on port ${PORT}`);
    });
  })
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
