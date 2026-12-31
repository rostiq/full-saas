import type { Locale } from '../preferences/preferences';

const en={
  login:'Sign in',register:'Create account',forgot:'Forgot password?',reset:'Set new password',logout:'Sign out',
  email:'Email address',password:'Password',newPassword:'New password',name:'Name',
  passwordHint:'Use 12–128 characters.',home:'Back to home',busy:'Please wait…',
  invalid:'Check the fields and try again.',credentials:'Authentication failed. Check your credentials or recovery link.',
  forbidden:'You do not have permission for this action.',
  conflict:'The information changed. Reload before saving.',
  rate:'Too many attempts. Please try again later.',unavailable:'Authentication is unavailable. Please try again.',
  registerAccepted:'Check your email for verification. For local development, run npm run auth:mailbox in your project.',
  recoveryAccepted:'If the account can be recovered, a link will be sent. For local development, use npm run auth:mailbox.',
  resetComplete:'Password updated. Sign in with your new password.',
  resetMissing:'Open the reset link from your email, or request a new link.',
  verified:'Email verified. You can now sign in.',verificationFailed:'Email verification failed or expired. Try signing up again.',
  navigation:'Account',signedIn:'Signed in as',requestReset:'Request reset link',workspace:'Open workspace',
};
export type AuthMessages=typeof en;
const uk:AuthMessages={
  login:'Увійти',register:'Створити акаунт',forgot:'Забули пароль?',reset:'Встановити новий пароль',logout:'Вийти',
  email:'Електронна пошта',password:'Пароль',newPassword:'Новий пароль',name:'Ім’я',
  passwordHint:'Використайте 12–128 символів.',home:'На головну',busy:'Зачекайте…',
  invalid:'Перевірте поля й спробуйте ще раз.',credentials:'Не вдалося підтвердити дані. Перевірте пароль або посилання для відновлення.',
  forbidden:'У вас немає дозволу на цю дію.',
  conflict:'Дані змінилися. Оновіть їх перед збереженням.',
  rate:'Забагато спроб. Спробуйте пізніше.',unavailable:'Вхід наразі недоступний. Спробуйте ще раз.',
  registerAccepted:'Перевірте пошту для підтвердження. Для локальної розробки виконайте npm run auth:mailbox у проєкті.',
  recoveryAccepted:'Якщо акаунт можна відновити, надійде посилання. Для локальної розробки використовуйте npm run auth:mailbox.',
  resetComplete:'Пароль оновлено. Увійдіть із новим паролем.',
  resetMissing:'Відкрийте посилання для відновлення з пошти або запитайте нове.',
  verified:'Пошту підтверджено. Тепер можна увійти.',verificationFailed:'Не вдалося підтвердити пошту або посилання прострочено. Спробуйте зареєструватися ще раз.',
  navigation:'Акаунт',signedIn:'Ви увійшли як',requestReset:'Запитати посилання для відновлення',workspace:'Відкрити робочий простір',
};
export const authMessages:Record<Locale,AuthMessages>={en,uk};
