/**
 * Port of `toapi.cli`, click -> commander.
 *
 * The original is an empty `click.group`: it carries the help text and the
 * version flag and has no subcommands yet. A click group with no arguments
 * prints its help and exits 0, which is what `cli()` does here.
 */

import { Command } from "commander";

import { __version__ } from "./index.js";

/** Builds the command tree without running it. */
export function createCli() {
  return new Command()
    .name("toapi")
    .description("Toapi - Every web site provides APIs.")
    .helpOption("-h, --help", "Show this message and exit.")
    .version(__version__, "-v, --version", "Show the version and exit.");
}

/** Runs the CLI. `argv` defaults to the real process arguments. */
export function cli(argv = process.argv) {
  const program = createCli();
  if (argv.length <= 2) {
    program.outputHelp();
    return program;
  }
  return program.parse(argv);
}
