/**
 * Port of the small slice of `colorama` that toapi uses.
 *
 * `colorama.init(autoreset=True)` is a no-op on POSIX -- the ANSI codes are
 * written straight through -- so the JS side just exposes the raw codes.
 */

export const Fore = {
  BLACK: "\x1b[30m",
  RED: "\x1b[31m",
  GREEN: "\x1b[32m",
  YELLOW: "\x1b[33m",
  BLUE: "\x1b[34m",
  MAGENTA: "\x1b[35m",
  CYAN: "\x1b[36m",
  WHITE: "\x1b[37m",
  RESET: "\x1b[39m",
};

export const Style = {
  BRIGHT: "\x1b[1m",
  DIM: "\x1b[2m",
  NORMAL: "\x1b[22m",
  RESET_ALL: "\x1b[0m",
};
