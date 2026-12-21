export function Loader() {
  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60">
      <p
        role="status"
        className="animate-loader-fill bg-[linear-gradient(white,white)] bg-clip-text bg-bottom bg-no-repeat font-mono text-[40px] font-bold text-transparent uppercase [-webkit-text-stroke:1px_white] motion-reduce:animate-none motion-reduce:text-white"
      >
        Loading
      </p>
    </div>
  );
}
