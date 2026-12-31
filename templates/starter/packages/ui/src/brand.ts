type BrandPalette = { action: string; hover: string; foreground: string };
type BrandConfig = {
  name: string;
  logo: string | null;
  showCredit: boolean;
  publicDescription: { en: string; uk: string };
  colors: { light: BrandPalette; dark: BrandPalette };
};

// Edit this file to brand the generated application and its component catalog.
export const brand: BrandConfig = {
  name: '__PROJECT_NAME__',
  logo: null,
  showCredit: true,
  publicDescription: { en: 'Your workspace starts here.', uk: 'Ваш робочий простір починається тут.' },
  colors: {
    light: { action: '#2255ca', hover: '#1d45a5', foreground: '#ffffff' },
    dark: { action: '#9ab8ff', hover: '#b8ceff', foreground: '#10254d' },
  },
};

type BrandColorTarget = { style: Pick<CSSStyleDeclaration, 'setProperty'> };

export function applyBrandColors(root: BrandColorTarget = document.documentElement, config = brand): void {
  for (const mode of ['light', 'dark'] as const) {
    const palette = config.colors[mode];
    root.style.setProperty(`--brand-${mode}-action`, palette.action);
    root.style.setProperty(`--brand-${mode}-hover`, palette.hover);
    root.style.setProperty(`--brand-${mode}-foreground`, palette.foreground);
  }
}
