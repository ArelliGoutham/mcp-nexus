<#import "footer.ftl" as loginFooter>
<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
<#assign mnClientName = "AI client">
<#if client??>
    <#if client.name?? && client.name?has_content>
        <#assign mnClientName = client.name>
    <#elseif client.clientId?? && client.clientId?has_content>
        <#assign mnClientName = client.clientId>
    </#if>
</#if>
<#assign mnPageId = pageId!"login">
<!DOCTYPE html>
<html class="${properties.kcHtmlClass!}" lang="${lang}"<#if realm.internationalizationEnabled> dir="${(locale.rtl)?then('rtl','ltr')}"</#if>>

<head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="robots" content="noindex, nofollow">

    <#if properties.meta?has_content>
        <#list properties.meta?split(' ') as meta>
            <meta name="${meta?split('==')[0]}" content="${meta?split('==')[1]}"/>
        </#list>
    </#if>
    <title>${msg("loginTitle",(realm.displayName!''))}</title>
    <link rel="icon" href="${url.resourcesPath}/img/favicon.ico" />
    <#if properties.stylesCommon?has_content>
        <#list properties.stylesCommon?split(' ') as style>
            <link href="${url.resourcesCommonPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <#if properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <#if properties.scripts?has_content>
        <#list properties.scripts?split(' ') as script>
            <script src="${url.resourcesPath}/${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <script type="importmap">
        {
            "imports": {
                "rfc4648": "${url.resourcesCommonPath}/vendor/rfc4648/rfc4648.js"
            }
        }
    </script>
    <script src="${url.resourcesPath}/js/menu-button-links.js" type="module"></script>
    <#if scripts??>
        <#list scripts as script>
            <script src="${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <script type="module">
        import { startSessionPolling } from "${url.resourcesPath}/js/authChecker.js";

        startSessionPolling(
            "${url.ssoLoginInOtherTabsUrl?no_esc}"
        );
    </script>
    <#if authenticationSession??>
        <script type="module">
            import { checkAuthSession } from "${url.resourcesPath}/js/authChecker.js";

            checkAuthSession(
                "${authenticationSession.authSessionIdHash}"
            );
        </script>
    </#if>
</head>

<body class="${properties.kcBodyClass!} ${bodyClass} mn-keycloak-body" data-page-id="login-${mnPageId}">
<div class="${properties.kcLoginClass!} pine-connect-login mn-kc-shell">
    <header class="mn-kc-topbar" role="banner">
        <a class="mn-kc-brand" href="${url.loginUrl}" aria-label="MCP Nexus">
            <span class="mn-kc-brand-mark" aria-hidden="true">MN</span>
            <span>MCP Nexus</span>
        </a>
        <nav class="mn-kc-nav" aria-label="MCP Nexus areas">
            <span>Home</span>
            <span>Customer</span>
            <span>Admin</span>
            <span>Docs</span>
            <span class="mn-kc-nav-active">Sign in</span>
            <span>Agent flow</span>
        </nav>
        <div class="mn-kc-search" aria-hidden="true">Search connectors</div>
    </header>

    <main class="mn-kc-main" role="main">
        <section class="mn-kc-intro" aria-label="MCP Nexus sign-in context">
            <p class="mn-kc-eyebrow">Sign in before approving access</p>
            <h1>Review the MCP request before continuing</h1>
            <p>Keycloak still owns credentials and sessions. MCP Nexus owns the surrounding product context.</p>
        </section>

        <div class="mn-kc-grid">
            <section class="mn-kc-context-card" aria-label="Authorization context">
                <div class="mn-kc-card-header">
                    <span class="mn-kc-pill">
                        <span aria-hidden="true">▣</span>
                        Login required
                    </span>
                    <span class="mn-kc-status">Secure redirect</span>
                </div>
                <h2>${kcSanitize(mnClientName)?no_esc} wants to connect to MCP Nexus</h2>
                <p>Sign in before reviewing connector permissions requested by this AI client.</p>

                <div class="mn-kc-connector">
                    <span class="mn-kc-connector-icon" aria-hidden="true">MN</span>
                    <div>
                        <strong>MCP Nexus connector</strong>
                        <span>Approved tools, account context, and permission review</span>
                    </div>
                </div>

                <div class="mn-kc-permission-list" aria-label="Requested access">
                    <div>
                        <strong>Read tools</strong>
                        <span>List available MCP tools and connector metadata.</span>
                    </div>
                    <span class="mn-kc-check" aria-hidden="true">✓</span>
                    <div>
                        <strong>Call tools</strong>
                        <span>Run approved actions from chat after policy checks.</span>
                    </div>
                    <span class="mn-kc-check" aria-hidden="true">✓</span>
                </div>

                <ol class="mn-kc-flow">
                    <li>
                        <span>1</span>
                        <div>
                            <strong>Start in MCP Nexus</strong>
                            <p>The customer sees who is asking and which connector is involved.</p>
                        </div>
                    </li>
                    <li>
                        <span>2</span>
                        <div>
                            <strong>Sign in with themed Keycloak</strong>
                            <p>Credentials, MFA, reset password, and session security remain in Keycloak.</p>
                        </div>
                    </li>
                    <li>
                        <span>3</span>
                        <div>
                            <strong>Return to permission approval</strong>
                            <p>After login, MCP Nexus resumes the connector approval flow.</p>
                        </div>
                    </li>
                </ol>
            </section>

            <section class="${properties.kcFormCardClass!} mn-kc-form-card" aria-label="Keycloak sign in">
                <header class="${properties.kcFormHeaderClass!} mn-kc-form-header">
                    <div class="mn-kc-form-brand">
                        <span class="mn-kc-brand-mark" aria-hidden="true">MN</span>
                        <strong>MCP Nexus</strong>
                    </div>
                    <#if realm.internationalizationEnabled && locale.supported?size gt 1>
                        <div class="${properties.kcLocaleMainClass!}" id="kc-locale">
                            <div id="kc-locale-wrapper" class="${properties.kcLocaleWrapperClass!}">
                                <div id="kc-locale-dropdown" class="menu-button-links ${properties.kcLocaleDropDownClass!}">
                                    <button tabindex="1" id="kc-current-locale-link" aria-label="${msg("languages")}" aria-haspopup="true" aria-expanded="false" aria-controls="language-switch1">${locale.current}</button>
                                    <ul role="menu" tabindex="-1" aria-labelledby="kc-current-locale-link" aria-activedescendant="" id="language-switch1" class="${properties.kcLocaleListClass!}">
                                        <#assign i = 1>
                                        <#list locale.supported as l>
                                            <li class="${properties.kcLocaleListItemClass!}" role="none">
                                                <a role="menuitem" id="language-${i}" class="${properties.kcLocaleItemClass!}" href="${l.url}">${l.label}</a>
                                            </li>
                                            <#assign i++>
                                        </#list>
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </#if>

                    <#if auth?has_content && auth.showUsername() && !auth.showResetCredentials()>
                        <#nested "show-username">
                        <div id="kc-username" class="${properties.kcFormGroupClass!}">
                            <label id="kc-attempted-username">${auth.attemptedUsername}</label>
                            <a id="reset-login" href="${url.loginRestartFlowUrl}" aria-label="${msg("restartLoginTooltip")}">
                                <div class="kc-login-tooltip">
                                    <i class="${properties.kcResetFlowIcon!}"></i>
                                    <span class="kc-tooltip-text">${msg("restartLoginTooltip")}</span>
                                </div>
                            </a>
                        </div>
                    <#else>
                        <h1 id="kc-page-title">
                            <#if mnPageId == "login">
                                Sign in to continue
                            <#else>
                                <#nested "header">
                            </#if>
                        </h1>
                    </#if>
                    <p class="mn-kc-form-subtitle">
                        This is the Keycloak page using the MCP Nexus theme. The form action,
                        validation, MFA, and session cookies are still handled by Keycloak.
                    </p>
                    <#if displayRequiredFields>
                        <p class="mn-kc-required"><span class="required">*</span> ${msg("requiredFields")}</p>
                    </#if>
                </header>

                <div id="kc-content" class="mn-kc-form-content">
                    <div id="kc-content-wrapper">
                        <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                            <div class="alert-${message.type} ${properties.kcAlertClass!} pf-m-<#if message.type = 'error'>danger<#else>${message.type}</#if>">
                                <div class="pf-c-alert__icon">
                                    <#if message.type = 'success'><span class="${properties.kcFeedbackSuccessIcon!}"></span></#if>
                                    <#if message.type = 'warning'><span class="${properties.kcFeedbackWarningIcon!}"></span></#if>
                                    <#if message.type = 'error'><span class="${properties.kcFeedbackErrorIcon!}"></span></#if>
                                    <#if message.type = 'info'><span class="${properties.kcFeedbackInfoIcon!}"></span></#if>
                                </div>
                                <span class="${properties.kcAlertTitleClass!}">${kcSanitize(message.summary)?no_esc}</span>
                            </div>
                        </#if>

                        <#nested "form">

                        <#if auth?has_content && auth.showTryAnotherWayLink()>
                            <form id="kc-select-try-another-way-form" action="${url.loginAction}" method="post">
                                <div class="${properties.kcFormGroupClass!}">
                                    <input type="hidden" name="tryAnotherWay" value="on"/>
                                    <a href="#" id="try-another-way"
                                       onclick="document.forms['kc-select-try-another-way-form'].requestSubmit();return false;">${msg("doTryAnotherWay")}</a>
                                </div>
                            </form>
                        </#if>

                        <#nested "socialProviders">

                        <#if displayInfo>
                            <div id="kc-info" class="${properties.kcSignUpClass!}">
                                <div id="kc-info-wrapper" class="${properties.kcInfoAreaWrapperClass!}">
                                    <#nested "info">
                                </div>
                            </div>
                        </#if>
                    </div>
                </div>

                <footer class="mn-kc-form-footer">
                    <p><strong>• Powered by Keycloak</strong></p>
                    <p>Theme-level customization only. MCP Nexus does not collect or proxy passwords.</p>
                    <@loginFooter.content/>
                </footer>
            </section>
        </div>
    </main>
</div>
</body>
</html>
</#macro>
