export function LockBadge({ name, verb = 'editing' }: { name: string; verb?: string }) {
  return (
    <span className="buzzer lit" title={`${name} is ${verb} this`}>
      <span className="sr-only">Locked: </span>{name}
    </span>
  );
}
