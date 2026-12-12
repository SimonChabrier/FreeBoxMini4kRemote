// Les messages des deux protocoles (pairing et remote) sont encodés en
// protobuf "length-delimited" : un varint de longueur suivi du message.
//
// La lib d'origine supposait qu'un paquet TCP = exactement un message dont la
// longueur tient sur un octet (< 128). Avec le TLS de Node, plusieurs messages
// peuvent arriver dans un même paquet (ou un message être coupé en deux), et
// certains dépassent 127 octets : on découpe donc proprement le flux ici.

function readVarint(buffer: Buffer): { value: number; size: number } | null {
  let value = 0;
  let shift = 0;
  for (let i = 0; i < buffer.length && i < 5; i++) {
    const byte = buffer[i];
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) {
      return { value, size: i + 1 };
    }
    shift += 7;
  }
  return null;
}

export class FrameReader {
  private pending: Buffer = Buffer.alloc(0);

  // Ajoute les octets reçus et renvoie les messages complets (préfixe de
  // longueur inclus, prêts pour `decodeDelimited`).
  push(data: Buffer): Buffer[] {
    this.pending = Buffer.concat([this.pending, data]);
    const frames: Buffer[] = [];
    for (;;) {
      const header = readVarint(this.pending);
      if (!header) break;
      const total = header.size + header.value;
      if (this.pending.length < total) break;
      frames.push(this.pending.subarray(0, total));
      this.pending = this.pending.subarray(total);
    }
    return frames;
  }

  reset() {
    this.pending = Buffer.alloc(0);
  }
}
