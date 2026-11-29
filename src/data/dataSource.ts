import { DataSource } from "typeorm";
import { DATABASE_PATH } from "../config";
import PokemonEntity from "./entities/pokemonEntity";
import TrainerEntity from "./entities/trainerEntity";
import InitialSchema1755216000000 from "./migrations/1755216000000-initialSchema";
import PokemonLimit1795824000000 from "./migrations/1795824000000-pokemonLimit";

export const createDataSource = (database: string) =>
  new DataSource({
    type: "better-sqlite3",
    database,
    synchronize: false,
    logging: false,
    entities: [PokemonEntity, TrainerEntity],
    migrations: [InitialSchema1755216000000, PokemonLimit1795824000000],
    migrationsRun: true,
    subscribers: [],
  });

export const AppDataSource = createDataSource(DATABASE_PATH);
