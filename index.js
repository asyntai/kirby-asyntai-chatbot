panel.plugin("asyntai/ai-chatbot", {
  components: {
    "k-asyntai-view": {
      props: {
        title: String,
        connected: Boolean,
        statusColor: String,
        statusText: String,
        accountEmail: String,
        connectUrl: String,
        saveUrl: String,
        resetUrl: String,
        expectedOrigin: String,
        siteId: String,
        scriptUrl: String,
        shareEnabled: Boolean
      },
      template: `
        <k-panel-inside class="k-asyntai-view">
          <k-header>
            {{ title }}
            <template #buttons>
              <k-button-group v-if="connected">
                <k-button icon="open" text="Open Asyntai dashboard" variant="filled" size="sm" @click="openDashboard" />
                <k-button icon="refresh" text="Reset" theme="negative" variant="filled" size="sm" @click="resetConnection" />
              </k-button-group>
            </template>
          </k-header>

          <k-box v-if="alertMessage" :theme="alertTheme" :text="alertMessage" :icon="alertTheme === 'positive' ? 'check' : 'alert'" style="margin-bottom: var(--spacing-6);" />

          <k-section label="Status" style="margin-bottom: var(--spacing-8);">
            <k-stats :reports="reports" size="large" />
          </k-section>

          <template v-if="!connected">
            <k-section label="Connect" style="margin-bottom: var(--spacing-8);">
              <k-box theme="info" icon="chat" text="Create a free Asyntai account or sign in to enable the chatbot." style="margin-bottom: var(--spacing-6);" />
              <k-toggle-field
                name="asyntai-share-connect"
                label="Page sharing"
                :value="shareOnConnect"
                :text="['Off', 'On']"
                help="Let the chatbot read my published pages directly, so its answers stay up to date. Only published pages that any visitor can already see. Nothing on your site is changed."
                style="margin-bottom: var(--spacing-6);"
                @input="shareOnConnect = $event"
              />
              <k-button-group>
                <k-button icon="key" text="Get started" variant="filled" theme="positive" size="lg" @click="openPopup" />
              </k-button-group>
              <k-text style="margin-top: var(--spacing-4); color: var(--color-text-dimmed);">
                <p>If it does not work, <a :href="fallbackUrl" @click="onFallbackClick" target="_blank" rel="noopener">open the connect window</a>.</p>
              </k-text>
            </k-section>
          </template>

          <template v-else>
            <k-section v-if="jsSnippet" label="Installation code" :buttons="[{ icon: copySuccess ? 'check' : 'copy', text: copySuccess ? 'Copied' : 'Copy', click: copyToClipboard }]" style="margin-bottom: var(--spacing-8);">
              <k-text style="margin-bottom: var(--spacing-3);">
                <p>Add this code to a template that is used on every page, for example <code>site/snippets/header.php</code> or <code>site/snippets/footer.php</code>.</p>
              </k-text>
              <k-code language="html">{{ jsSnippet }}</k-code>
            </k-section>

            <k-toggle-field
              :key="'asyntai-share-' + shareKey"
              name="asyntai-share"
              label="Page sharing"
              :value="shareOn"
              :disabled="shareBusy"
              :text="['Off', 'On']"
              help="Share my published pages with the chatbot. Asyntai reads the published pages that any visitor can already see, and checks them again for changes. Nothing on your site is changed."
              style="margin-bottom: var(--spacing-8);"
              @input="onShareToggle"
            />

            <k-section label="Settings">
              <k-box theme="none" icon="cog">
                <k-text>
                  <p>Set up your AI chatbot, review chat logs and more in the <a href="https://asyntai.com/dashboard" target="_blank" rel="noopener">Asyntai dashboard</a>. To change how the AI answers, <a href="https://asyntai.com/dashboard#setup" target="_blank" rel="noopener">open the AI setup</a>.</p>
                </k-text>
              </k-box>
            </k-section>
          </template>
        </k-panel-inside>
      `,
      data() {
        return {
          alertMessage: '',
          alertTheme: 'positive',
          currentState: '',
          copySuccess: false,
          shareOnConnect: true,
          shareOn: this.shareEnabled,
          shareBusy: false,
          shareKey: 0,
          syncFailed: false,
          syncValue: '',
          syncText: ''
        };
      },
      computed: {
        reports() {
          const list = [{
            label: 'Chatbot',
            value: this.statusText,
            info: this.connected ? (this.accountEmail || ' ') : 'Sign in to enable the chatbot',
            theme: this.connected ? 'positive' : 'negative',
            icon: this.connected ? 'check' : 'cancel'
          }];
          if (this.connected) {
            list.push({
              label: 'Pages shared',
              value: this.shareOn ? (this.syncValue || '…') : 'Off',
              info: this.shareOn ? (this.syncText || ' ') : 'Turn on page sharing below',
              theme: !this.shareOn ? 'passive' : (this.syncFailed ? 'negative' : 'positive'),
              icon: 'page'
            });
          }
          return list;
        },
        fallbackUrl() {
          if (!this.currentState) {
            return this.connectUrl;
          }
          const base = this.connectUrl;
          return base + (base.indexOf('?') > -1 ? '&' : '?') + 'state=' + encodeURIComponent(this.currentState);
        },
        jsSnippet() {
          if (!this.connected || !this.siteId) return '';
          const url = this.scriptUrl || 'https://asyntai.com/static/js/chat-widget.js';
          return `<script>(function(){var l=function(){var s=document.createElement("script");s.src=${JSON.stringify(url)};s.async=true;s.setAttribute("data-asyntai-id",${JSON.stringify(this.siteId)});document.head.appendChild(s)};if(document.readyState==="complete"){l()}else{window.addEventListener("load",l)}})();<\/script>`;
        }
      },
      mounted() {
        // Generate initial state for fallback link
        this.generateState();
        this.refreshStatus(0);
      },
      methods: {
        api() {
          return this.$api || window.panel.api;
        },
        showAlert(msg, ok) {
          this.alertMessage = msg;
          this.alertTheme = ok ? 'positive' : 'negative';
        },
        generateState() {
          this.currentState = 'kirby_' + Math.random().toString(36).substr(2, 9);
        },
        openDashboard() {
          window.open('https://asyntai.com/dashboard', '_blank', 'noopener,noreferrer');
        },
        openPopup() {
          this.startConnect(this.shareOnConnect);
        },
        // The sign-in window opens at once, inside the click, so a popup
        // blocker lets it through. It is pointed at the sign-in page as soon
        // as the page feed is parked. If parking fails, connecting works as
        // before, only without page sharing.
        startConnect(share) {
          const w = 800, h = 720;
          const y = window.top.outerHeight / 2 + window.top.screenY - (h / 2);
          const x = window.top.outerWidth / 2 + window.top.screenX - (w / 2);
          const pop = window.open('', 'asyntai_connect', `toolbar=no,location=no,status=no,menubar=no,scrollbars=yes,resizable=yes,width=${w},height=${h},top=${y},left=${x}`);

          if (!pop) {
            this.showAlert('Popup blocked. Please allow popups or use the link below.', false);
            return;
          }
          const go = (state) => {
            this.currentState = state;
            const base = this.connectUrl;
            try {
              pop.location.href = base + (base.indexOf('?') > -1 ? '&' : '?') + 'state=' + encodeURIComponent(state);
            } catch (e) {}
            this.pollForConnection(state);
          };
          this.api().post('asyntai/prepare', { share: share ? 1 : 0 })
            .then((res) => {
              if (res && res.success && res.state) {
                go(res.state);
              } else {
                this.generateState();
                go(this.currentState);
              }
            })
            .catch(() => {
              this.generateState();
              go(this.currentState);
            });
        },
        onFallbackClick() {
          // Generate new state and start polling when fallback link is clicked
          this.generateState();
          setTimeout(() => {
            this.pollForConnection(this.currentState);
          }, 1000);
        },
        pollForConnection(state) {
          // Signing up can take a few minutes, so keep waiting for 10 minutes.
          const until = Date.now() + 10 * 60 * 1000;
          const check = () => {
            if (Date.now() > until) return;
            const script = document.createElement('script');
            const cb = 'asyntai_cb_' + Date.now();
            script.src = this.expectedOrigin + '/connect-status.js?state=' + encodeURIComponent(state) + '&cb=' + cb;
            
            window[cb] = (data) => {
              try { delete window[cb]; } catch(e) {}
              if (data && data.site_id) {
                this.saveConnection(data);
                return;
              }
              setTimeout(check, 500);
            };
            
            script.onerror = () => {
              setTimeout(check, 1000);
            };
            
            document.head.appendChild(script);
          };
          setTimeout(check, 800);
        },
        saveConnection(data) {
          this.showAlert('Asyntai connected. Saving…', true);
          const payload = {
            site_id: data.site_id || '',
            script_url: data.script_url || '',
            account_email: data.account_email || ''
          };

          this.api().post('asyntai/save', payload)
          .then(json => {
            if (!json || !json.success) throw new Error((json && json.error) || 'Save failed');
            this.showAlert('Asyntai connected successfully!', true);
            setTimeout(() => {
              window.location.reload();
            }, 1000);
          })
          .catch(err => {
            this.showAlert('Could not save settings: ' + (err && err.message || err), false);
          });
        },
        resetConnection() {
          if (!confirm('Are you sure you want to reset the Asyntai connection?')) {
            return;
          }

          this.api().post('asyntai/reset')
          .then(() => {
            window.location.reload();
          })
          .catch(err => {
            this.showAlert('Reset failed: ' + (err && err.message || err), false);
          });
        },
        onShareToggle(value) {
          const on = !!value;
          this.shareBusy = true;
          this.api().post('asyntai/share', { enabled: on ? 1 : 0 })
            .then((res) => {
              this.shareBusy = false;
              if (!res || !res.success) {
                this.shareKey++;
                if (res && res.needs_connect) {
                  this.showAlert('Sign in to Asyntai once more to share your pages.', true);
                  this.startConnect(true);
                  return;
                }
                this.showAlert((res && res.error) || 'Could not save.', false);
                return;
              }
              this.shareOn = on;
              this.showAlert(on ? 'Page sharing is on.' : 'Page sharing is off. Asyntai can no longer read your pages.', true);
              this.refreshStatus(0);
            })
            .catch(() => {
              this.shareBusy = false;
              this.shareKey++;
              this.showAlert('Could not save.', false);
            });
        },
        refreshStatus(tries) {
          this.syncFailed = false;
          this.syncValue = '';
          this.syncText = '';
          if (!this.connected || !this.shareOn) {
            return;
          }
          this.api().get('asyntai/status')
            .then((res) => {
              if (!res || !res.success) {
                this.syncValue = '-';
                this.syncText = 'Could not load the status.';
                return;
              }
              const s = res.sync;
              if (!s) {
                this.syncValue = '0';
                this.syncText = 'Asyntai has not read your pages yet.';
                return;
              }
              if (s.status === 'syncing') {
                this.syncValue = '…';
                this.syncText = 'Reading your pages…';
                if (tries < 20) {
                  setTimeout(() => this.refreshStatus(tries + 1), 5000);
                }
                return;
              }
              if (s.status === 'failed') {
                this.syncFailed = true;
                this.syncValue = '!';
                this.syncText = 'The last read failed: ' + (s.error || 'unknown error');
                return;
              }
              this.syncValue = String(s.count || 0);
              this.syncText = 'Asyntai checks them again for changes.';
            })
            .catch(() => {
              this.syncValue = '-';
              this.syncText = 'Could not load the status.';
            });
        },
        copyToClipboard() {
          const snippet = this.jsSnippet;
          if (!snippet) return;

          // Use the modern clipboard API if available
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(snippet)
              .then(() => {
                this.copySuccess = true;
                setTimeout(() => {
                  this.copySuccess = false;
                }, 2000);
              })
              .catch(() => {
                // Fallback for older browsers
                this.fallbackCopy(snippet);
              });
          } else {
            this.fallbackCopy(snippet);
          }
        },
        fallbackCopy(text) {
          const textarea = document.createElement('textarea');
          textarea.value = text;
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          try {
            document.execCommand('copy');
            this.copySuccess = true;
            setTimeout(() => {
              this.copySuccess = false;
            }, 2000);
          } catch (err) {
            this.showAlert('Failed to copy to clipboard', false);
          }
          document.body.removeChild(textarea);
        }
      }
    }
  }
});
