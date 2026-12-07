// `server-only` in vitest (task 8.1, TASK-183). Next resolves `import "server-only"` itself and
// fails a build whose client bundle reaches such a module; vitest runs outside Next, so the import
// resolves here, to nothing.
export {};
