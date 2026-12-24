export function Feedback({ error, success }: { error?: string; success?: string }) {
  if (!error && !success) return null;
  return <p className="feedback" role={error ? "alert" : "status"}>{error || success}</p>;
}
