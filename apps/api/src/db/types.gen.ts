export interface ReleaseGroup {
  first_release_year: number | null;
  mbid: string;
  title: string;
}
export interface DB {
  release_group: ReleaseGroup;
}
