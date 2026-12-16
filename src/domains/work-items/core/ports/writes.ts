import type { Attachment, Note, Row } from './work';

export type Draft = {
  kind: Row['kind'];
  title: string;
  text: string;
  expected?: string;
  areas: string[];
  projectId: string;
};
export type Upload = { name: string; contentType: string; data: Uint8Array<ArrayBuffer> };

export interface WorkWrites {
  create(operationId: string, draft: Draft): Promise<string>;
  note(operationId: string, id: string, text: string): Promise<Note>;
  attach(operationId: string, id: string, file: Upload): Promise<Attachment>;
}

export interface Files {
  read(id: string, fileId: string): Promise<Upload>;
}
