export function GuessError({ message }: { message: string }) {
  return (
    <p role="alert" className="mt-4 rounded-md bg-black/60 px-4 py-2 text-white">
      {message}
    </p>
  );
}
