package pl.pesam.plac.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import pl.pesam.plac.R
import pl.pesam.plac.ui.components.OnlineStatusPill
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.PesamPrimaryButton
import pl.pesam.plac.ui.components.pesamTextFieldColors
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.AccentResztki
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate950

@Composable
fun LoginScreen(
    lastEmail: String,
    isLoading: Boolean,
    isOnline: Boolean,
    errorMessage: String?,
    onSignIn: (email: String, password: String) -> Unit
) {
    var email by remember { mutableStateOf(lastEmail) }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }

    LaunchedEffect(lastEmail) {
        if (email.isBlank() && lastEmail.isNotBlank()) {
            email = lastEmail
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Slate950)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp),
                contentAlignment = Alignment.CenterEnd
            ) {
                OnlineStatusPill(isOnline = isOnline)
            }

            Image(
                painter = painterResource(id = R.drawable.pesam_icon_fg_1797250230452),
                contentDescription = "PESAM PLAC",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(88.dp)
                    .clip(RoundedCornerShape(22.dp))
            )

            Spacer(Modifier.height(14.dp))

            Text(
                text = "PESAM PLAC",
                style = MaterialTheme.typography.displaySmall,
                color = AccentResztki
            )
            Text(
                text = "Aplikacja terenowa kierowcy i magazynu",
                style = MaterialTheme.typography.bodyMedium,
                color = Slate400
            )

            Spacer(Modifier.height(24.dp))

            PesamCard {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text(
                        text = "Logowanie do systemu PESAM",
                        style = MaterialTheme.typography.titleMedium,
                        color = Slate50
                    )

                    if (!errorMessage.isNullOrBlank()) {
                        PesamBanner(message = errorMessage, isError = true)
                    }

                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text("Adres e-mail") },
                        leadingIcon = { Icon(Icons.Default.Person, contentDescription = null, tint = Slate400) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = pesamTextFieldColors()
                    )

                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Hasło") },
                        leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null, tint = Slate400) },
                        trailingIcon = {
                            IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                Icon(
                                    imageVector = if (passwordVisible) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                    contentDescription = null,
                                    tint = Slate400
                                )
                            }
                        },
                        visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = pesamTextFieldColors()
                    )

                    if (isLoading) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 10.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(color = AccentMeldunek)
                        }
                    } else {
                        PesamPrimaryButton(
                            text = "Zaloguj się",
                            onClick = { onSignIn(email, password) },
                            enabled = email.isNotBlank() && password.isNotBlank(),
                            accentColor = AccentMeldunek
                        )
                    }
                }
            }
        }
    }
}
