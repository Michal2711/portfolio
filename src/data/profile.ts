/** Everything that is true about the owner of the portfolio, not about a project. */
export interface Profile {
  id: string;
  name: string;
  field: string;
  github: string;
  /** Leave null to hide the button. */
  email: string | null;
}

export const profile: Profile = {
  id: 'michal2711',
  name: 'Michał Kopeć',
  field: 'uczenie maszynowe i algorytmy',
  github: 'https://github.com/Michal2711',
  email: 'michalkopec1111@wp.pl',
};
