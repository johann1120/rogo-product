export type Role = 'viewer' | 'requester' | 'product_owner';
export type Switches = {
  canCreate: boolean;
  canAddNotes: boolean;
  canAddFiles: boolean;
  canAnswerQuestions: boolean;
  canTalkToAgent: boolean;
  canManageAreas: boolean;
  canOrderWork: boolean;
  canControlWork: boolean;
};
type Site = { name: string; link: string };
export type Product = { productId: string; name: string; role: Role | null; can: Switches };
export type PlaceId = { productId: string };
export type Person = {
  person: { id: string; name: string };
  site: Site;
  places: Product[];
  otherSites: Site[];
  lastPlace: PlaceId | null;
};
export type Place = PlaceId & { key: string; customer: string; product: string; can: Switches };

export interface CurrentPerson {
  current(): Promise<Person>;
  remember(place: PlaceId): Promise<void>;
}
