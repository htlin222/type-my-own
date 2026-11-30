# Type My Own prompt log

Reusable versions of the prompts from this project conversation, in chronological order. Replace `<ACCOUNT_EMAIL>` with the appropriate address when reusing the sign-in prompt.

1. **Deploy with Wrangler.** Deploy Type My Own to `type-my-own.hsiehting.com` using Cloudflare Wrangler. If a browser is needed, use ego-lite.
2. **Use the existing browser session.** Ego-lite is already signed in. Use its existing session for any browser steps.
3. **Use my sign-in address.** If a sign-in step asks for my email address, use `<ACCOUNT_EMAIL>`.
4. **Test the deployment.** The setup is complete. Open the deployed app in ego-lite, verify that it loads, and test the main user flows. Report anything that fails.
5. **Implement internationalization.** Add internationalization to Type My Own so users can switch between English and Traditional Chinese. Translate the interface, including navigation, forms, and status messages.
6. **Set up CI/CD and versioned releases.** Run the build and tests on pull requests from `develope` to `main`. After a successful merge, deploy and publish a versioned GitHub release. Use ego-lite to create a fine-grained GitHub token with the minimum permissions needed for the workflow, and store it as a repository Actions secret.
7. **Automate the promotion pull request.** After a successful build on `develope`, automatically open a pull request to `main` if one is not already open.
8. **Test with real EPUB files.** Use the EPUBs in `~/Downloads/Telegram Desktop` to test file import. Check that the app extracts readable text, saves the book to the shelf, and opens it in the reader. Report files that fail and why.
9. **Verify what gets uploaded.** When I import an EPUB or paste text, verify what the app sends to the server. Check whether it uploads the original EPUB, the extracted text, or both, and how the original-file option affects that behavior.
10. **Verify where imported books are stored.** Trace where the app stores book metadata, imported text, and original files. Identify which data goes into our database, which goes into object storage, and which is cached only on the device.
11. **Test import robustness.** Retest the import workflows with representative files and text. Check what happens with invalid input and interrupted uploads, fix issues you can reproduce, and verify that users can retry failed imports.
12. **Polish the user experience.** Walk through adding a book, finding it on the shelf, and opening it for typing. Improve unclear labels, awkward interactions, and loading, success, and error states.
13. **Clean up the repository and README.** Do a repository housekeeping pass. Update the README for discoverability with a clear project description, relevant search terms, and accurate badges for the build, releases, and license where applicable.
14. **Review the project for further improvements.** Look over the project and suggest the highest-value ways to improve its presentation, documentation, and maintainability. Prioritize the suggestions by impact and effort.
15. **Test every Add a Book tab in Traditional Chinese.** Open **加入書籍** in ego-lite and test **檔案**, **貼上文字**, **古騰堡計畫**, **維基百科**, and **共享書架**. Verify each flow through to the book appearing on the shelf and opening in the reader. Reproduce and fix failures, then retest the affected flows.
16. **Improve code quality, performance, and safety.** Benchmark the main workflows before making changes. Simplify the code, strengthen input handling and data safety, and aim to cut elapsed time by 50% across the key workflows where feasible. Run regression tests and report the before-and-after results for each measured workflow.
17. **Save these prompts for reuse.** Collect the prompts from this project conversation in `PROMPTS_LOG.md` as a chronological list. Polish each one into a clear, reusable prompt while preserving its intent and requirements.
