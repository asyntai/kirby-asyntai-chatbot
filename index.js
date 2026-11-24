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
        <k-panel-inside>
          <k-view class="k-asyntai-view">
            <k-header>
              {{ title }}
            </k-header>
            
            <div v-if="alertMessage" style="padding: 1rem; margin-bottom: 1.5rem; border-left: 4px solid; border-radius: 4px;" :style="{ borderColor: alertTheme === 'positive' ? '#16a34a' : '#dc2626', backgroundColor: alertTheme === 'positive' ? '#f0fdf4' : '#fef2f2' }">
              <p style="margin: 0;" :style="{ color: alertTheme === 'positive' ? '#15803d' : '#991b1b' }">{{ alertMessage }}</p>
            </div>

            <k-box theme="info">
              <k-text>
                <p style="margin: 0; font-size: 1rem;">
                  <strong>Status:</strong> <span :style="{ color: statusColor, fontWeight: '600' }">{{ statusText }}</span><template v-if="connected && accountEmail"> as <strong>{{ accountEmail }}</strong></template><template v-if="connected"> <button @click="resetConnection" style="display: inline; margin-left: 0.5rem; padding: 0.25rem 0.5rem; background-color: transparent; color: #dc2626; border: 1px solid #dc2626; border-radius: 3px; font-size: 0.75rem; cursor: pointer; transition: all 0.2s;" @mouseover="$event.target.style.backgroundColor='#dc2626'; $event.target.style.color='white'" @mouseout="$event.target.style.backgroundColor='transparent'; $event.target.style.color='#dc2626'">Reset</button></template>
                </p>
              </k-text>
            </k-box>

            <div v-if="connected && jsSnippet" style="margin-top: 2rem; padding: 2rem; border: 1px solid #e5e7eb; border-radius: 8px; background: #ffffff;">
              <h3 style="font-size: 1.25rem; font-weight: 600; margin: 0 0 1rem 0; color: #111827;">Installation Code</h3>
              <p style="font-size: 0.875rem; margin: 0 0 1rem 0; color: #6b7280;">
                Copy and paste this code into your website's template (e.g., in <code style="padding: 0.125rem 0.375rem; background: #f3f4f6; border-radius: 3px; font-family: monospace; font-size: 0.875rem;">site/snippets/header.php</code> or <code style="padding: 0.125rem 0.375rem; background: #f3f4f6; border-radius: 3px; font-family: monospace; font-size: 0.875rem;">site/snippets/footer.php</code>) to enable the chatbot on your site:
              </p>
              <div style="position: relative;">
                <pre style="margin: 0; padding: 1rem; background: #1f2937; color: #f9fafb; border-radius: 6px; overflow-x: auto; font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace; font-size: 0.875rem; line-height: 1.5;">{{ jsSnippet }}</pre>
                <button @click="copyToClipboard" style="position: absolute; top: 0.75rem; right: 0.75rem; padding: 0.5rem 1rem; background-color: #3b82f6; color: white; border: none; border-radius: 4px; font-size: 0.75rem; font-weight: 600; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; gap: 0.375rem;" @mouseover="$event.target.style.backgroundColor='#2563eb'" @mouseout="$event.target.style.backgroundColor='#3b82f6'">
                  <span v-if="!copySuccess">
                    <svg style="width: 1rem; height: 1rem; display: inline-block; vertical-align: middle;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
                    </svg>
                    Copy
                  </span>
                  <span v-else style="color: white;">
                    <svg style="width: 1rem; height: 1rem; display: inline-block; vertical-align: middle;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
                    </svg>
                    Copied!
                  </span>
                </button>
              </div>
              <div style="margin-top: 1rem; padding: 0.75rem; background: #fef3c7; border-left: 4px solid #f59e0b; border-radius: 4px;">
                <p style="margin: 0; font-size: 0.875rem; color: #92400e;">
                  <strong>Important:</strong> Make sure to add this code to a template file that is included on all pages where you want the chatbot to appear.
                </p>
              </div>
            </div>

            <div v-if="connected" style="margin-top: 2rem; padding: 2.5rem; border: 1px solid #e5e7eb; border-radius: 8px; background: #ffffff; text-align: center;">
              <p style="font-size: 1.125rem; margin: 0 0 1.5rem 0; color: #111827; font-weight: 600;">Set up your AI chatbot, review chat logs and more:</p>
              <div style="display: flex; justify-content: center; margin-bottom: 1.5rem;">
                <button @click="openDashboard" style="padding: 0.75rem 1.5rem; background-color: #16a34a; color: white; border: 1px solid #15803d; border-radius: 4px; font-size: 0.875rem; font-weight: 600; cursor: pointer; transition: all 0.2s;" @mouseover="$event.target.style.backgroundColor='#15803d'" @mouseout="$event.target.style.backgroundColor='#16a34a'">
                  Open Asyntai Panel
                </button>
              </div>
              <p style="margin: 0; font-size: 0.875rem; color: #6b7280;">
                <strong>Tip:</strong> If you want to change how the AI answers, please <a href="https://asyntai.com/dashboard#setup" target="_blank" rel="noopener" style="color: #2563eb; text-decoration: underline;">go here</a>.
              </p>
              <div style="margin-top: 1.5rem; padding-top: 1.25rem; border-top: 1px solid #e5e7eb; text-align: left;">
                <label style="display: flex; align-items: flex-start; gap: 0.5rem; cursor: pointer;">
                  <input type="checkbox" :checked="shareOn" @change="onShareToggle" style="margin-top: 0.25rem;">
                  <span>
                    <strong style="color: #111827;">Share my published pages with the chatbot</strong><br>
                    <small style="color: #6b7280;">Asyntai reads the published pages that any visitor can already see, and checks them again for changes. Nothing on your site is changed.</small>
                  </span>
                </label>
                <p v-if="syncText" style="margin: 0.5rem 0 0 0; font-size: 0.875rem; color: #4b5563;">{{ syncText }}</p>
              </div>
            </div>

            <div v-if="!connected" style="margin-top: 2rem; padding: 2.5rem; border: 1px solid #e5e7eb; border-radius: 8px; background: #ffffff; text-align: center;">
              <p style="font-size: 1.125rem; margin: 0 0 1.5rem 0; color: #111827;">Create a free Asyntai account or sign in to enable the chatbot</p>
              <label style="display: inline-flex; align-items: flex-start; gap: 0.5rem; text-align: left; max-width: 560px; margin: 0 auto 1.25rem auto; cursor: pointer;">
                <input type="checkbox" v-model="shareOnConnect" style="margin-top: 0.25rem;">
                <span style="color: #111827;">Let the chatbot read my published pages directly, so its answers stay up to date.<br><small style="color: #6b7280;">Only published pages that any visitor can already see. Nothing on your site is changed.</small></span>
              </label>
              <div style="display: flex; justify-content: center; margin-bottom: 1rem;">
                <button @click="openPopup" style="padding: 0.75rem 1.5rem; background-color: #16a34a; color: white; border: 1px solid #15803d; border-radius: 4px; font-size: 0.875rem; font-weight: 600; cursor: pointer; transition: all 0.2s;" @mouseover="$event.target.style.backgroundColor='#15803d'" @mouseout="$event.target.style.backgroundColor='#16a34a'">
                  Get started
                </button>
              </div>
              <p style="margin: 0; font-size: 0.875rem; color: #6b7280;">
                If it doesn't work, <a :href="fallbackUrl" @click="onFallbackClick" target="_blank" rel="noopener" style="color: #2563eb; text-decoration: underline;">open the connect window</a>.
              </p>
            </div>
          </k-view>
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
          syncText: ''
        };
      },
      computed: {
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
        onShareToggle(event) {
          const box = event.target;
          const on = !!box.checked;
          this.api().post('asyntai/share', { enabled: on ? 1 : 0 })
            .then((res) => {
              if (!res || !res.success) {
                box.checked = !on;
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
              box.checked = !on;
              this.showAlert('Could not save.', false);
            });
        },
        refreshStatus(tries) {
          if (!this.connected || !this.shareOn) {
            this.syncText = '';
            return;
          }
          this.api().get('asyntai/status')
            .then((res) => {
              if (!res || !res.success) {
                this.syncText = '';
                return;
              }
              const s = res.sync;
              if (!s) {
                this.syncText = 'Asyntai has not read your pages yet.';
                return;
              }
              if (s.status === 'syncing') {
                this.syncText = 'Reading your pages…';
                if (tries < 20) {
                  setTimeout(() => this.refreshStatus(tries + 1), 5000);
                }
                return;
              }
              if (s.status === 'failed') {
                this.syncText = 'The last read failed: ' + (s.error || 'unknown error');
                return;
              }
              this.syncText = 'Pages shared: ' + (s.count || 0) + ' items. Asyntai checks them again for changes.';
            })
            .catch(() => {
              this.syncText = '';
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
