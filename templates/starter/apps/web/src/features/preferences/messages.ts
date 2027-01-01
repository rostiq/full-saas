import type { Locale, Theme } from './preferences';
const en = {
  audit:'Access audit',auditEmpty:'No account access changes have been recorded.',auditActor:'Actor ID',auditTarget:'Target account ID',auditRevision:'Revision',auditOperation:'Operation ID',
  privacy:'Privacy policy',terms:'Terms of use',policies:'Site policies',
  builtWith: 'Built with', skip: 'Skip to content', apiContract: 'API contract', language: 'Language', theme: 'Theme',
  light: 'Light', dark: 'Dark', system: 'System',
  signInRequired:'Sign in to your workspace', privateDescription:'Verify your identity to continue.', dashboardNav:'Workspace navigation', dashboard:'Dashboard', openMenu:'Open navigation', closeMenu:'Close navigation', emptyActivity:'No activity has been recorded yet.',
  profile:'Profile',settings:'Account settings',security:'Security settings',save:'Save changes',saved:'Changes saved.',profileTitle:'Your profile',verifiedEmail:'Verified email address',avatarFallback:'Profile avatar initials',securityDetails:'Your email is verified. To set a new password, use the secure recovery flow.',notFound:'Page not found.',
  administration:'Users',administrationTitle:'User administration',accountRole:'Role',accountState:'Account state',member:'Member',admin:'Administrator',active:'Active',suspended:'Suspended',unverified:'Not verified',selfAccount:'Your account — managed by another administrator.',nextPage:'Next page',firstPage:'First page',noAccounts:'No users on this page.',accessDenied:'Administrator access is required.',adminChecking:'Loading users…',
  confirmAccess:'Confirm access change',confirmAccessDetail:'This changes the account’s access. Suspending it revokes its sessions immediately.',confirm:'Confirm change',cancel:'Cancel',closeDialog:'Close dialog',dismissNotification:'Dismiss notification',serviceError:'Something went wrong',serviceErrorDetail:'Reload to try again. No changes are assumed to have been saved.',
  directoryCaption:'User directory',searchUsers:'Search by name or email',allRoles:'All roles',allStates:'All states',applyFilters:'Apply filters',clearFilters:'Clear filters',manage:'Manage',closeEditor:'Close editor',pagination:'Directory pagination',previousPage:'Previous page',page:'Page',actions:'Actions',
  workspace: 'Your workspace', intro: 'Monitor your starter application and check that your API and database are connected.',
  next: 'Next steps', journey: 'Define your first user journey.', reuse: 'Reuse the shared UI and add your feature.',
  quality: 'Run the quality gates before opening a PR.', status: 'System status',
  checking: 'Checking the API and database…', unreachable: 'Could not reach the service. Try refreshing.', checked: 'Latest check completed.',
  refresh: 'Refresh', api: 'API', database: 'Database', up: 'Operational', down: 'Unavailable', unknown: 'Not checked',
};
export type Messages = typeof en;
const uk: Messages = {
  audit:'Журнал доступу',auditEmpty:'Змін доступу ще не зафіксовано.',auditActor:'ID виконавця',auditTarget:'ID цільового акаунта',auditRevision:'Ревізія',auditOperation:'ID операції',
  privacy:'Політика конфіденційності',terms:'Умови користування',policies:'Політики сайту',
  builtWith: 'Створено за допомогою', skip: 'Перейти до вмісту', apiContract: 'Контракт API', language: 'Мова', theme: 'Тема',
  light: 'Світла', dark: 'Темна', system: 'Системна',
  signInRequired:'Увійдіть до робочого простору', privateDescription:'Підтвердьте особу, щоб продовжити.', dashboardNav:'Навігація робочого простору', dashboard:'Огляд', openMenu:'Відкрити навігацію', closeMenu:'Закрити навігацію', emptyActivity:'Поки що немає записів активності.',
  profile:'Профіль',settings:'Налаштування акаунта',security:'Налаштування безпеки',save:'Зберегти зміни',saved:'Зміни збережено.',profileTitle:'Ваш профіль',verifiedEmail:'Підтверджена електронна пошта',avatarFallback:'Ініціали аватара профілю',securityDetails:'Пошту підтверджено. Для нового пароля скористайтеся захищеним відновленням.',notFound:'Сторінку не знайдено.',
  administration:'Користувачі',administrationTitle:'Керування користувачами',accountRole:'Роль',accountState:'Стан акаунта',member:'Учасник',admin:'Адміністратор',active:'Активний',suspended:'Призупинений',unverified:'Не підтверджено',selfAccount:'Ваш акаунт — ним керує інший адміністратор.',nextPage:'Наступна сторінка',firstPage:'Перша сторінка',noAccounts:'На цій сторінці немає користувачів.',accessDenied:'Потрібні права адміністратора.',adminChecking:'Завантаження користувачів…',
  confirmAccess:'Підтвердити зміну доступу',confirmAccessDetail:'Це змінить доступ акаунта. Призупинення одразу відкличе його сесії.',confirm:'Підтвердити зміну',cancel:'Скасувати',closeDialog:'Закрити діалог',dismissNotification:'Закрити сповіщення',serviceError:'Щось пішло не так',serviceErrorDetail:'Перезавантажте сторінку. Зміни не вважаються збереженими.',
  directoryCaption:'Каталог користувачів',searchUsers:'Пошук за ім’ям або поштою',allRoles:'Усі ролі',allStates:'Усі стани',applyFilters:'Застосувати фільтри',clearFilters:'Скинути фільтри',manage:'Керувати',closeEditor:'Закрити редактор',pagination:'Пагінація каталогу',previousPage:'Попередня сторінка',page:'Сторінка',actions:'Дії',
  workspace: 'Ваш робочий простір', intro: 'Стежте за станом застосунку та перевіряйте підключення API й бази даних.',
  next: 'Наступні кроки', journey: 'Визначте перший сценарій користувача.', reuse: 'Використайте спільні компоненти та додайте свою функцію.',
  quality: 'Запустіть перевірки якості перед відкриттям PR.', status: 'Стан системи',
  checking: 'Перевірка API та бази даних…', unreachable: 'Не вдалося підключитися. Спробуйте оновити.', checked: 'Останню перевірку завершено.',
  refresh: 'Оновити', api: 'API', database: 'База даних', up: 'Працює', down: 'Недоступно', unknown: 'Не перевірено',
};
export const messages: Record<Locale, Messages> = { en, uk };
export const languageNames: Record<Locale, string> = { en: 'English', uk: 'Українська' };
export function themeLabel(copy: Messages, theme: Theme) { return copy[theme]; }
