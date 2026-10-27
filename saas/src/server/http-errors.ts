// Application failures carry a safe public message independently from the framework's response adapter.
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
