# Git Fellow

Git Fellow is the app you open when a project should start the same way every time: a local folder, a GitHub repository, and a `dev` branch for the work you are doing now. `main` is the branch that can deploy.

Your Git name, email, and token are saved once, on this computer. Deploy is per project. Choose FTP with a password or SFTP with a key file, and that connection belongs only to that repository. A push to `main`, or a GitHub release cut from `main`, uploads the project through GitHub Actions. The password or key is stored only as a secret there, not in the app.

![New project screen, with deploy set to upload after a push to main](docs/preview.png)

## Install

Download the build for your computer from [Releases](https://github.com/ionut2016/git-fellow/releases).

- Windows: `Git Fellow Setup 0.1.0.exe`
- Apple Silicon: `Git Fellow-0.1.0-arm64-mac.zip`
- Intel Mac: `Git Fellow-0.1.0-mac.zip`

On a Mac, unzip the archive and move `Git Fellow.app` into Applications. These builds are not signed with an Apple or Windows certificate. On a Mac, right-click the app and choose Open the first time.

## What you do in the app

- Save a Git name, email, GitHub personal access token, and a local projects folder
- See projects saved in the app, and Git repositories already sitting in that folder
- Create a project with a local folder, a GitHub repository, `main`, and `dev`
- Turn deploy on for that project only

Deploy is a switch on the new-project form. When it is on, choose FTP with a password or SFTP with a private key file, then enter the host, username, and remote directory for that project. Git Fellow reads the key from that file once. The password or key is stored as a GitHub Actions secret on that repository and is not kept afterward. Projects that already have the workflow show the same switch on the project list, which turns that GitHub Action off or back on.

FTP uploads use [FTP-Deploy-Action](https://github.com/SamKirkland/FTP-Deploy-Action). SFTP uploads use [SFTP-Deploy-Action](https://github.com/wlixcc/SFTP-Deploy-Action). The remote SFTP folder must already exist. Either way, the workflow runs when one of these happens, chosen during setup:

- A push to `main` only
- A GitHub release published from `main` only

Day-to-day work belongs on `dev`. `main` stays the default branch.

## Requirements

- [Git](https://git-scm.com/) on the PATH
  - Windows: Git for Windows
  - Mac: Xcode Command Line Tools or Homebrew Git
- A classic GitHub personal access token with the **repo** and **workflow** scopes

The token is encrypted with the operating system credential store (Windows) or Keychain (macOS).

## Develop

```bash
npm install
npm run dev
```

## Build an installer

On Windows:

```bash
npm run dist:win
```

On a Mac:

```bash
npm run dist:mac
```

On Windows, `npm run dist:win` builds the Windows installer. A Mac disk image has to be built on macOS. The Mac downloads for this version are unsigned zip archives.

## What a new project contains

- `README.md` and `.gitignore`
- `.github/workflows/ftp-deploy.yml` when deploy is on
- Local Git history with `main` and `dev` pushed to GitHub
- For FTP: Actions secrets `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`, `FTP_REMOTE_DIR`, and `FTP_PORT`
- For SFTP: Actions secrets `SFTP_SERVER`, `SFTP_USERNAME`, `SFTP_PRIVATE_KEY`, `SFTP_REMOTE_DIR`, `SFTP_PORT`, and `SFTP_KEY_PASSPHRASE` when the key has a passphrase

Secrets are written before the first push, so the deploy workflow can read them if `main` is pushed during setup.

![It ain't much, but it's honest work](docs/honest-work.webp)

## License

Git Fellow is released under the [MIT License](LICENSE).
