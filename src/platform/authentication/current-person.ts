export type Role = 'viewer' | 'requester' | 'product_owner';
export type Switches = {
  canCreate: boolean;
  canAddNotes: boolean;
  canAddFiles: boolean;
  canAnswerQuestions: boolean;
  canTalkToAgent: boolean;
  canManageAreas: boolean;
  canOrderWork: boolean;
};
type Site = { name: string; link: string };
export type Project = { projectId: string; name: string; role: Role; can: Switches };
export type Product = { productId: string; name: string; role: Role | null; can: Switches; projects: Project[] };
export type PlaceId = { productId: string; projectId: string | null };
export type Person = {
  person: { id: string; name: string };
  site: Site;
  places: Product[];
  otherSites: Site[];
  lastPlace: PlaceId | null;
};
export type Place = PlaceId & { key: string; customer: string; product: string; can: Switches; projects: Project[] };

export interface CurrentPerson {
  current(): Promise<Person>;
  remember(place: PlaceId): Promise<void>;
}
