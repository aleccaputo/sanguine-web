# sanguine-web

React Router 7 (framework mode) + Vite. See the
[React Router docs](https://reactrouter.com/home) for details on supported
features.

## Development

Run the Vite dev server:

```shellscript
npm run dev
```

## Deployment

First, build your app for production:

```sh
npm run build
```

Then run the app in production mode:

```sh
npm start
```

Now you'll need to pick a host to deploy it to.

### DIY

If you're familiar with deploying Express applications you should be right at
home. Just make sure to deploy the output of `npm run build`

- `build/server`
- `build/client`
