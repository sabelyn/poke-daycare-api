import type { MigrationInterface, QueryRunner } from "typeorm";

export default class PokemonLimit1795824000000 implements MigrationInterface {
  public up = async (queryRunner: QueryRunner): Promise<void> => {
    await queryRunner.query(
      `CREATE TRIGGER "TRG_Pokemon_trainerLimit"
        BEFORE INSERT ON "Pokemon"
        WHEN (
          SELECT COUNT(*) FROM "Pokemon"
          WHERE "trainerUsername" = NEW."trainerUsername"
        ) >= 2
        BEGIN
          SELECT RAISE(ABORT, 'Trainer already has 2 registered Pokemon');
        END`,
    );
  };

  public down = async (queryRunner: QueryRunner): Promise<void> => {
    await queryRunner.query(`DROP TRIGGER "TRG_Pokemon_trainerLimit"`);
  };
}
