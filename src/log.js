import { Fore, Style } from "./colors.js";

export const DEBUG = 10;
export const INFO = 20;
export const WARNING = 30;
export const ERROR = 40;

/** `datefmt="%Y/%m/%d %H:%M:%S"` */
function asctime(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

export class Logger {
  constructor(name, level = DEBUG) {
    this.name = name;
    this.level = level;
    // `logging.basicConfig` writes to stderr.
    this.stream = process.stderr;
  }

  /** `format="%(asctime)s %(message)-10s "` */
  emit(level, message) {
    if (level < this.level) return;
    this.stream.write(`${asctime()} ${message.padEnd(10)} \n`);
  }

  info(color, kind, message) {
    this.emit(INFO, `${color}[${kind.padEnd(8)}] OK ${message}${Style.RESET_ALL}`);
  }

  error(kind, message) {
    this.emit(ERROR, `${Fore.RED}[${kind.padEnd(8)}] FAIL ${message}${Style.RESET_ALL}`);
  }
}

export const logger = new Logger("toapi.log");
