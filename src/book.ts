export interface Word {
  english: string;
  russian: string;
  pronunciationRu: string | null;
  ipa: string | null;
}

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Label extends Region {
  wordId: string;
  prompt: Region;
  rotation?: number;
}

export interface Page {
  number: number;
  title: string;
  width: number;
  height: number;
  image: string;
  labels: Label[];
}
