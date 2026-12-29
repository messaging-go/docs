// @ts-check
const fs = require('node:fs');
const path = require('node:path');
const {themes} = require('prism-react-renderer');

const localizedDoc = /[\\/]i18n[\\/][^\\/]+[\\/]docusaurus-plugin-content-docs[\\/]current[\\/](.+)$/;

/**
 * Docusaurus reads `sidebar_position` from the translated file, so every reorder would have to be
 * repeated in each language. Translated pages take their position from the English page instead.
 *
 * @type {import('@docusaurus/types').ParseFrontMatter}
 */
async function parseFrontMatter(params) {
  const result = await params.defaultParseFrontMatter(params);
  const match = params.filePath.match(localizedDoc);
  const source = match && path.join(__dirname, 'docs', match[1]);
  if (!source || !fs.existsSync(source)) {
    return result;
  }
  const english = await params.defaultParseFrontMatter({
    ...params,
    filePath: source,
    fileContent: fs.readFileSync(source, 'utf8'),
  });
  return {
    ...result,
    frontMatter: {...result.frontMatter, sidebar_position: english.frontMatter.sidebar_position},
  };
}

/**
 * Lets scripts/start.js serve every language on one port: the default language proxies the others,
 * and each one gets its own hot reload socket.
 *
 * @type {import('@docusaurus/types').PluginModule}
 */
function devLocales({baseUrl}) {
  const ports = JSON.parse(process.env.DEV_LOCALE_PORTS ?? '{}');
  return {
    name: 'dev-locales',
    configureWebpack() {
      if (process.env.NODE_ENV !== 'development') {
        return {};
      }
      const pathname = `${baseUrl}ws`;
      return /** @type {import('webpack').Configuration} */ ({
        devServer: {
          client: {webSocketURL: {pathname}},
          webSocketServer: {type: 'ws', options: {path: pathname}},
          proxy: Object.entries(ports).map(([locale, port]) => ({
            context: (pathname) => `${pathname}/`.startsWith(`${baseUrl}${locale}/`),
            target: `http://127.0.0.1:${port}`,
            ws: true,
          })),
        },
      });
    },
  };
}

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'messaging-go',
  tagline: 'Processing messages in Go made easy, whichever broker you use',
  url: 'https://messaging-go.github.io',
  baseUrl: '/docs/',
  trailingSlash: true,
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  favicon: 'img/logo.svg',

  organizationName: 'messaging-go',
  projectName: 'docs',

  markdown: {
    parseFrontMatter,
    hooks: {
      onBrokenMarkdownLinks: 'throw',
      onBrokenMarkdownImages: 'throw',
    },
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'zh-Hans', 'ne'],
    localeConfigs: {
      en: {label: 'English'},
      'zh-Hans': {label: '简体中文'},
      ne: {label: 'नेपाली'},
    },
  },

  plugins: [devLocales],

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          // baseUrl already ends in /docs/, so pages live at /docs/introduction/... and not /docs/docs/...
          routeBasePath: '/',
          sidebarPath: require.resolve('./sidebars.js'),
          // Order comes from sidebar_position only, never from file names such as 01-intro.md.
          numberPrefixParser: false,
          editUrl: 'https://github.com/messaging-go/docs/edit/main/',
          editLocalizedFiles: true,
        },
        blog: false,
        theme: {
          customCss: require.resolve('./src/css/custom.css'),
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      navbar: {
        title: 'messaging-go',
        logo: {
          alt: 'messaging-go logo',
          src: 'img/logo.svg',
        },
        items: [
          {
            type: 'doc',
            docId: 'introduction/getting-started',
            position: 'right',
            label: 'Getting Started',
          },
          {
            type: 'doc',
            docId: 'middlewares/introduction',
            position: 'right',
            label: 'Middlewares',
          },
          {
            to: '/category/integrations',
            position: 'right',
            label: 'Integrations',
          },
          {
            to: '/category/examples',
            position: 'right',
            label: 'Examples',
          },
          {
            href: 'https://github.com/messaging-go',
            label: 'GitHub',
            position: 'right',
          },
          {
            type: 'localeDropdown',
            position: 'right',
          },
        ],
      },
      metadata: [{name: 'keywords', content: 'golang, messaging, kafka, sqs, pubsub, consumer, middleware, backoff'}],
      footer: {
        style: 'dark',
        links: [
          {
            title: 'Docs',
            items: [
              {label: 'Introduction', to: '/introduction/getting-started'},
              {label: 'Core Features', to: '/category/core-features'},
              {label: 'Middlewares', to: '/middlewares/introduction'},
            ],
          },
          {
            title: 'Repositories',
            items: [
              {label: 'core', href: 'https://github.com/messaging-go/core'},
              {label: 'kafka', href: 'https://github.com/messaging-go/kafka'},
              {label: 'sqs', href: 'https://github.com/messaging-go/sqs'},
              {label: 'pubsub', href: 'https://github.com/messaging-go/pubsub'},
            ],
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()} messaging-go. Built with Docusaurus.`,
      },
      prism: {
        theme: themes.github,
        darkTheme: themes.dracula,
        additionalLanguages: ['bash', 'go'],
      },
    }),
};

module.exports = config;
