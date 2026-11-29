import bcrypt from "bcrypt";
import { inject, injectable } from "inversify";
import type {
  IPokemonRepository,
  ITrainerRepository,
  ITrainerService,
} from "../contracts";
import { pokemonRepositoryId, trainerRepositoryId } from "../contracts";
import { isSqliteError } from "../data/sqliteErrors";
import { UsernameUnavailableError } from "../errors";

const BCRYPT_ROUNDS = 10;

@injectable()
export default class TrainerService implements ITrainerService {
  constructor(
    @inject(trainerRepositoryId)
    private readonly _trainerRepository: ITrainerRepository,
    @inject(pokemonRepositoryId)
    private readonly _pokemonRepository: IPokemonRepository,
  ) {}

  public authenticateTrainer = async (username: string, password: string) => {
    const trainer = await this._trainerRepository.findOne({
      select: { username: true, password: true },
      where: { username },
    });

    if (trainer) {
      return bcrypt.compare(password, trainer.password);
    }

    return false;
  };

  public registerNewTrainer = async (username: string, password: string) => {
    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);
    try {
      await this._trainerRepository.insert({
        username,
        password: hashedPassword,
      });
    } catch (err) {
      if (isSqliteError(err, "SQLITE_CONSTRAINT_PRIMARYKEY")) {
        throw new UsernameUnavailableError(username);
      }
      throw err;
    }
  };

  public addStepsToTrainer = async (username: string, steps: number) => {
    await this._pokemonRepository.increment(
      { trainer: { username } },
      "exp",
      steps,
    );
  };
}
