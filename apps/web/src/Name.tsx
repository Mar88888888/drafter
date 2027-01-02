/** A nickname that may break after an underscore, because 20 characters don't always fit on a line. */
export function Name({ children }: { children: string | null }) {
  const [first, ...rest] = (children ?? '').split(/(?<=_)/);
  return (
    <>
      {first}
      {rest.map((part, index) => [<wbr key={index} />, part])}
    </>
  );
}
