// Settings › About: the version, the privacy policy and support pages, the credits, and that Sprig isn't medical
// advice. The links show once the website's address is set (`expo.extra.siteUrl` in app.json).
import { Linking } from 'react-native';
import { SITE_URL, VERSION } from '../../features/settings/about';
import { SettingsGroup, SettingsPage, SettingsRow } from '../../features/settings/Page';

const open = (page: string) => Linking.openURL(`${SITE_URL}/${page}`).catch(() => undefined);

export default function About() {
  return (
    <SettingsPage title="About" intro={`Sprig, a simple baby tracker. Version ${VERSION}.`} grouped>
      {SITE_URL && (
        <SettingsGroup first>
          <SettingsRow glyph="report" title="Privacy policy" onPress={() => open('privacy')} action />
          <SettingsRow glyph="edit" title="Support" onPress={() => open('support')} action />
        </SettingsGroup>
      )}
      <SettingsGroup
        first={!SITE_URL}
        label="Not medical advice"
        footer="Sprig keeps track of what you record. It doesn’t diagnose anything or give medical advice. If you’re worried about your baby, call your doctor."
      >
        {null}
      </SettingsGroup>
      <SettingsGroup
        label="Credits"
        footer="Set in Allo by Josh Puckett, built on Inter by Rasmus Andersson, both under the SIL Open Font License. Growth percentiles use the WHO Child Growth Standards. Made with React Native, Expo, TinyBase and other open-source projects."
      >
        {null}
      </SettingsGroup>
    </SettingsPage>
  );
}
