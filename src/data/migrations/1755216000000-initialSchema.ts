import type { MigrationInterface, QueryRunner } from "typeorm";

export default class InitialSchema1755216000000 implements MigrationInterface {
  public up = async (queryRunner: QueryRunner): Promise<void> => {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "Trainers" (
        "username" text PRIMARY KEY NOT NULL,
        "password" text NOT NULL
      )`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "Pokemon" (
        "registrationId" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        "pokemonId" integer NOT NULL,
        "nickname" text,
        "isFemale" boolean NOT NULL DEFAULT (0),
        "levelAtRegistration" integer NOT NULL,
        "exp" integer NOT NULL,
        "moves" text NOT NULL,
        "trainerUsername" text,
        CONSTRAINT "FK_9d970485e6a8b1900bea753c7e3" FOREIGN KEY ("trainerUsername")
          REFERENCES "Trainers" ("username") ON DELETE NO ACTION ON UPDATE NO ACTION
      )`,
    );
  };

  public down = async (queryRunner: QueryRunner): Promise<void> => {
    await queryRunner.query(`DROP TABLE "Pokemon"`);
    await queryRunner.query(`DROP TABLE "Trainers"`);
  };
}
