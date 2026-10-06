declare module 'thirty-two' {
  export function encode(input: string | Buffer): Buffer;
  export function decode(input: string): Buffer;
}
