export type Area = {
  id: string;
  name: string;
  ancestors: string[];
  parentId: string | null;
  order: number;
  archived: boolean;
  version: number;
  canAdd: boolean;
};

export type Tree = { areas: Area[]; canAddRoot: boolean };

export interface Areas {
  tree(): Promise<Tree>;
}
